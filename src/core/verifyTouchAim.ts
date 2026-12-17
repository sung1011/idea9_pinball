import { applySilence, createBallBody } from './ballBody';
import { listChainBursts } from './chainSkillFx';
import { heroActiveSlots } from '../heroes/heroArchetype';
import { HERO_IDS, type HeroId } from '../heroes/heroIds';
import { createActionBus } from '../input/actionBus';
import { bindPcInput, TOUCH_AIM_TAP_SLOP_PX } from '../input/pcInput';
import { createPlayerControl } from '../input/playerControl';
import { createTouchPad } from '../input/touchPad';
import type { SkillSlot } from '../input/actionTypes';
import { resetMatchFieldFx } from './matchFieldReset';
import { setTrapZone } from './trapZones';
import { ULT_ENERGY_MAX } from './ultEnergy';
import { listWellBursts } from './wellSkillFx';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function fireOn(
  el: EventTarget,
  type: string,
  init: PointerEventInit,
): void {
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      ...init,
    }),
  );
}

/** 触屏瞄准：点空白瞄向并释放；滑动只改向；技能键再点仍释放；鼠键路径不动。 */
export function verifyTouchAim(): void {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px';
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 200;
  canvas.style.cssText = 'width:200px;height:200px;display:block';
  host.appendChild(canvas);
  document.body.appendChild(host);

  const identity = { scale: 1, offsetX: 0, offsetY: 0 };
  const cleanups: Array<() => void> = [];
  const attach = (
    bus: ReturnType<typeof createActionBus>,
    getAimingSlot: () => SkillSlot | 0,
  ): (() => void) => {
    const unbind = bindPcInput({
      bus,
      canvas,
      getTransform: () => identity,
      getAimingSlot,
    });
    cleanups.push(unbind);
    return unbind;
  };

  const tapAt = (x: number, y: number, pointerType: string): void => {
    const common: PointerEventInit = {
      pointerType,
      button: 0,
      buttons: 1,
      clientX: x,
      clientY: y,
    };
    fireOn(canvas, 'pointerdown', common);
    fireOn(canvas, 'pointerup', { ...common, buttons: 0 });
  };

  try {
    let aiming: SkillSlot | 0 = 1;
    const bus = createActionBus();
    const unbind = attach(bus, () => aiming);
    tapAt(10, 20, 'touch');
    const tap = bus.sample(10, 10);
    assert(tap.confirmRelease, '触屏瞄准：点空白应 confirm/release');
    assert(tap.hasAim, '触屏瞄准：点空白应先把 aim 对准触点');
    assert(Math.abs(tap.aimX) < 1e-6 && Math.abs(tap.aimY - 1) < 1e-6, '触屏瞄准：点空白 aim 应对准触点世界坐标');
    assert(Math.abs((tap.pointerY ?? 0) - 20) < 1e-6, '触屏瞄准：指针应为触点世界坐标');

    aiming = 1;
    fireOn(canvas, 'pointerdown', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 10,
      clientY: 10,
    });
    fireOn(canvas, 'pointermove', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 10,
      clientY: 10 + TOUCH_AIM_TAP_SLOP_PX + 8,
    });
    fireOn(canvas, 'pointerup', {
      pointerType: 'touch',
      button: 0,
      buttons: 0,
      clientX: 10,
      clientY: 10 + TOUCH_AIM_TAP_SLOP_PX + 8,
    });
    const drag = bus.sample(10, 10);
    assert(!drag.confirmRelease, '触屏瞄准：滑动抬手不应释放');
    assert(drag.hasAim, '触屏瞄准：滑动应只改瞄准方向');
    assert(drag.aimY > 0.9, '触屏瞄准：滑动 aim 应跟触点');

    aiming = 0;
    tapAt(40, 10, 'touch');
    const idle = bus.sample(10, 10);
    assert(!idle.confirmRelease, '触屏瞄准：未进瞄时点空白只纠偏、不释放');
    assert(idle.hasAim, '触屏瞄准：未进瞄点空白仍应改 aim');

    aiming = 1;
    fireOn(canvas, 'pointerdown', {
      pointerType: 'mouse',
      button: 0,
      buttons: 1,
      clientX: 30,
      clientY: 10,
    });
    const mouseDown = bus.sample(10, 10);
    assert(mouseDown.confirmRelease, '触屏瞄准：鼠标左键仍应在按下时释放');
    fireOn(canvas, 'pointerup', {
      pointerType: 'mouse',
      button: 0,
      buttons: 0,
      clientX: 30,
      clientY: 10,
    });
    const mouseUp = bus.sample(10, 10);
    assert(!mouseUp.confirmRelease, '触屏瞄准：鼠标抬起不应再推一次释放');

    const hud = document.createElement('button');
    hud.type = 'button';
    hud.setAttribute('data-touch-control', 'help');
    hud.style.cssText = 'position:absolute;left:0;top:0;width:24px;height:24px';
    host.appendChild(hud);
    aiming = 1;
    fireOn(hud, 'pointerdown', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 8,
      clientY: 8,
    });
    fireOn(hud, 'pointerup', {
      pointerType: 'touch',
      button: 0,
      buttons: 0,
      clientX: 8,
      clientY: 8,
    });
    const hudTap = bus.sample(10, 10);
    assert(!hudTap.confirmRelease, '触屏瞄准：点 HUD 控件不应当成点空白释放');

    unbind();

    const padBus = createActionBus();
    const padUnbind = attach(padBus, () => 1);
    createTouchPad(host, padBus);
    const skillBtn = host.querySelector<HTMLButtonElement>('button.touchSkillBtn');
    if (!skillBtn) {
      throw new Error('触屏瞄准：应有技能键');
    }
    fireOn(skillBtn, 'pointerdown', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 20,
      clientY: 180,
    });
    const skillTap = padBus.sample(10, 10);
    assert(skillTap.skillPress === 1, '触屏瞄准：再点同技能键仍应走技能按下');
    assert(!skillTap.confirmRelease, '触屏瞄准：点技能键不应抢成点空白释放');
    fireOn(skillBtn, 'pointerup', {
      pointerType: 'touch',
      button: 0,
      buttons: 0,
      clientX: 20,
      clientY: 180,
    });
    padUnbind();

    const player = createBallBody({
      x: 10,
      y: 10,
      color: 0xe24a4a,
      facingX: 1,
      facingY: 0,
    });
    const control = createPlayerControl();
    const playBus = createActionBus();
    const playUnbind = attach(playBus, () => control.getAimingSlot());
    control.tick(player, playBus.sample(player.x, player.y), 0);
    playBus.reset();
    control.tick(
      player,
      {
        aimX: 1,
        aimY: 0,
        hasAim: true,
        steerAim: true,
        skillPress: 1,
        confirmRelease: false,
        cancelAim: false,
      },
      0,
    );
    assert(control.getAimingSlot() === 1, '触屏瞄准：应按技能进入瞄准');
    tapAt(10, 20, 'touch');
    control.tick(player, playBus.sample(player.x, player.y), 0);
    assert(control.getAimingSlot() === 0, '触屏瞄准：点空白应释放当前瞄准技能');
    assert(control.getWindup()?.slot === 1, '触屏瞄准：点空白释放后应走现有前摇');
    assert(Math.abs(player.facingY - 1) < 1e-6, '触屏瞄准：释放朝向应对准触点');
    playUnbind();

    const dragPlayer = createBallBody({
      x: 10,
      y: 10,
      color: 0xe24a4a,
      facingX: 1,
      facingY: 0,
    });
    const dragCtl = createPlayerControl();
    const dragBus = createActionBus();
    const dragUnbind = attach(dragBus, () => dragCtl.getAimingSlot());
    dragCtl.tick(
      dragPlayer,
      {
        aimX: 1,
        aimY: 0,
        hasAim: true,
        steerAim: true,
        skillPress: 2,
        confirmRelease: false,
        cancelAim: false,
      },
      0,
    );
    fireOn(canvas, 'pointerdown', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 10,
      clientY: 10,
    });
    fireOn(canvas, 'pointermove', {
      pointerType: 'touch',
      button: 0,
      buttons: 1,
      clientX: 10,
      clientY: 10 + TOUCH_AIM_TAP_SLOP_PX + 8,
    });
    fireOn(canvas, 'pointerup', {
      pointerType: 'touch',
      button: 0,
      buttons: 0,
      clientX: 10,
      clientY: 10 + TOUCH_AIM_TAP_SLOP_PX + 8,
    });
    dragCtl.tick(dragPlayer, dragBus.sample(dragPlayer.x, dragPlayer.y), 0);
    assert(dragCtl.getAimingSlot() === 2, '触屏瞄准：滑动抬手应仍停在瞄准');
    assert(!dragCtl.getWindup(), '触屏瞄准：滑动不应进入前摇');
    dragUnbind();

    verifyAllHeroesSecondClickAndHudAimGuard();
  } finally {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    host.remove();
  }
}

function verifyAllHeroesSecondClickAndHudAimGuard(): void {
  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:0;top:0;width:960px;height:540px;--hud-pad:8px;--hud-safe-top:0px;--hud-safe-right:0px;--hud-safe-bottom:0px;--hud-safe-left:0px';
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  canvas.style.cssText = 'width:960px;height:540px;display:block';
  host.appendChild(canvas);
  document.body.appendChild(host);

  const bus = createActionBus();
  const pad = createTouchPad(host, bus);
  const ctl = createPlayerControl('hook');
  const worldTransform = { scale: 40, offsetX: 0, offsetY: 0 };
  const unbind = bindPcInput({
    bus,
    canvas,
    getTransform: () => worldTransform,
    getAimingSlot: () => ctl.getAimingSlot(),
  });

  const skillBtns = host.querySelectorAll<HTMLButtonElement>('button.touchSkillBtn');
  const ultBtn = host.querySelector<HTMLButtonElement>('button.touchUltBtn');
  const cancelBtn = host.querySelector<HTMLButtonElement>('button.touchCancel');
  if (skillBtns.length !== 3 || !ultBtn || !cancelBtn) {
    unbind();
    host.remove();
    throw new Error('二次点击释放自测：应有 3 枚主动技能键、必杀键与取消键');
  }
  const btnOf = (hero: HeroId, slot: SkillSlot): HTMLButtonElement => {
    if (slot === 5) {
      return ultBtn;
    }
    const idx = heroActiveSlots(hero).indexOf(slot);
    if (idx < 0 || !skillBtns[idx]) {
      throw new Error(`二次点击释放自测：英雄 ${hero} 槽 ${slot} 不是主动按键`);
    }
    return skillBtns[idx];
  };

  try {
    // 1) 全 9 英雄 × (3 主动 + 1 必杀)（共 36 项可点击技能）：点击技能键进预瞄准 → 再次点击同一技能键必须立即释放
    for (const hero of HERO_IDS) {
      for (const slot of [...heroActiveSlots(hero), 5 as const]) {
        for (const pointerType of ['mouse', 'touch'] as const) {
          resetMatchFieldFx();
          bus.reset();
          bus.clearPointer();
          const me = createBallBody({
            x: 10,
            y: 6.5,
            color: 0xe24a4a,
            team: 'red',
            hero,
            facingX: -1,
            facingY: 0,
          });
          const foe = createBallBody({
            x: 6.8,
            y: 6.5,
            color: 0x3b82f6,
            team: 'blue',
            hero: 'hook',
            facingX: 1,
            facingY: 0,
          });
          ctl.setHero(me, hero);
          me.ultEnergy = ULT_ENERGY_MAX;
          pad.sync({
            aimingSlot: 0,
            skillCds: ctl.getSkillCds(),
            windupSlot: 0,
            fineTuneOn: false,
            hero,
            energy: me.ultEnergy,
          });
          const btn = btnOf(hero, slot);
          const rect = btn.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;

          // 第 1 次点击技能按钮：进入预瞄准态，且上方弹出「取消」
          fireOn(btn, 'pointerdown', { pointerType, button: 0, buttons: 1, clientX: cx, clientY: cy });
          fireOn(btn, 'pointerup', { pointerType, button: 0, buttons: 0, clientX: cx, clientY: cy });
          ctl.tick(me, bus.sample(me.x, me.y), 1 / 60, [me, foe]);
          pad.sync({
            aimingSlot: ctl.getAimingSlot(),
            skillCds: ctl.getSkillCds(),
            windupSlot: ctl.getWindup()?.slot ?? 0,
            fineTuneOn: false,
            hero,
            energy: me.ultEnergy,
          });
          assert(
            ctl.getAimingSlot() === slot && !cancelBtn.hidden,
            `二次点击释放：${hero} 槽 ${slot} (${pointerType}) 第 1 次点击应进入预瞄准并显示取消`,
          );

          // 第 2 次点击同一技能按钮：必须立即释放（退出预瞄准，进入冷却或消耗必杀能量）
          fireOn(btn, 'pointerdown', { pointerType, button: 0, buttons: 1, clientX: cx, clientY: cy });
          fireOn(btn, 'pointerup', { pointerType, button: 0, buttons: 0, clientX: cx, clientY: cy });
          ctl.tick(me, bus.sample(me.x, me.y), 1 / 60, [me, foe]);
          pad.sync({
            aimingSlot: ctl.getAimingSlot(),
            skillCds: ctl.getSkillCds(),
            windupSlot: ctl.getWindup()?.slot ?? 0,
            fineTuneOn: false,
            hero,
            energy: me.ultEnergy,
          });
          assert(
            ctl.getAimingSlot() === 0 && cancelBtn.hidden,
            `二次点击释放：${hero} 槽 ${slot} (${pointerType}) 再次点击同技能按钮应立即释放并退出瞄准`,
          );
          if (slot === 5) {
            assert(
              me.ultEnergy < ULT_ENERGY_MAX,
              `二次点击释放：${hero} 必杀槽 5 (${pointerType}) 再次点击释放应消耗必杀能量`,
            );
          } else {
            assert(
              ctl.getSkillCds()[slot - 1] > 0,
              `二次点击释放：${hero} 槽 ${slot} (${pointerType}) 再次点击释放应进入技能冷却`,
            );
          }
        }
      }
    }

    // 2) 同帧快速双击同一技能键：第 2 次按下不应被 ActionBus 吞掉，应同帧进瞄并立即释放
    resetMatchFieldFx();
    bus.reset();
    bus.clearPointer();
    const fastMe = createBallBody({ x: 10, y: 6.5, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1, facingY: 0 });
    ctl.setHero(fastMe, 'hook');
    pad.sync({ aimingSlot: 0, skillCds: [0, 0, 0, 0], fineTuneOn: false, hero: 'hook', energy: 50 });
    const btn2 = btnOf('hook', 2);
    fireOn(btn2, 'pointerdown', { pointerType: 'mouse', button: 0, buttons: 1 });
    fireOn(btn2, 'pointerup', { pointerType: 'mouse', button: 0, buttons: 0 });
    fireOn(btn2, 'pointerdown', { pointerType: 'mouse', button: 0, buttons: 1 });
    fireOn(btn2, 'pointerup', { pointerType: 'mouse', button: 0, buttons: 0 });
    ctl.tick(fastMe, bus.sample(fastMe.x, fastMe.y), 1 / 60, [fastMe]);
    assert(
      ctl.getAimingSlot() === 0 && ctl.getSkillCds()[1] > 0,
      '二次点击释放：同帧连续点击同一技能按钮两次应直接完成进瞄与释放，不吞第 2 次点击',
    );

    // 3) PC 鼠标从战场左侧目标移向右下角技能栏点击技能按钮：瞄准方向应保持指向左侧目标，不被拉偏到右下角
    resetMatchFieldFx();
    bus.reset();
    bus.clearPointer();
    const mouseMe = createBallBody({
      x: 10,
      y: 6.5,
      color: 0xe24a4a,
      team: 'red',
      hero: 'hook',
      facingX: -1,
      facingY: 0,
    });
    ctl.setHero(mouseMe, 'hook');
    // 先在战场左侧 (clientX=140, clientY=260 -> world=(3.5, 6.5)) 瞄准敌方方向
    fireOn(canvas, 'pointermove', { pointerType: 'mouse', buttons: 0, clientX: 140, clientY: 260 });
    // 随后鼠标一路向右下角滑向技能栏去点 1 技能按钮
    const b1Rect = btnOf('hook', 1).getBoundingClientRect();
    const b1x = b1Rect.left + b1Rect.width / 2;
    const b1y = b1Rect.top + b1Rect.height / 2;
    fireOn(canvas, 'pointermove', { pointerType: 'mouse', buttons: 0, clientX: 460, clientY: 360 });
    fireOn(canvas, 'pointermove', { pointerType: 'mouse', buttons: 0, clientX: 700, clientY: 440 });
    fireOn(canvas, 'pointermove', { pointerType: 'mouse', buttons: 0, clientX: b1Rect.left - 12, clientY: b1Rect.top - 18 });
    fireOn(btnOf('hook', 1), 'pointerdown', { pointerType: 'mouse', button: 0, buttons: 1, clientX: b1x, clientY: b1y });
    fireOn(btnOf('hook', 1), 'pointerup', { pointerType: 'mouse', button: 0, buttons: 0, clientX: b1x, clientY: b1y });
    const firstAimSample = bus.sample(mouseMe.x, mouseMe.y);
    ctl.tick(mouseMe, firstAimSample, 1 / 60, [mouseMe]);
    assert(ctl.getAimingSlot() === 1, '鼠标点技能键：第 1 次点击应进入 1 技能预瞄准');
    assert(
      firstAimSample.hasAim && firstAimSample.aimX < -0.85,
      `鼠标点技能键：鼠标移去右下角点按钮时应保持入栏前的左侧战场瞄准方向，不应被拉偏到右下角 (aimX=${firstAimSample.aimX.toFixed(2)}, aimY=${firstAimSample.aimY.toFixed(2)})`,
    );
    fireOn(btnOf('hook', 1), 'pointerdown', { pointerType: 'mouse', button: 0, buttons: 1, clientX: b1x, clientY: b1y });
    fireOn(btnOf('hook', 1), 'pointerup', { pointerType: 'mouse', button: 0, buttons: 0, clientX: b1x, clientY: b1y });
    ctl.tick(mouseMe, bus.sample(mouseMe.x, mouseMe.y), 1 / 60, [mouseMe]);
    assert(
      ctl.getAimingSlot() === 0 && ctl.getSkillCds()[0] > 0 && mouseMe.facingX < -0.85,
      '鼠标点技能键：再次点击同一技能按钮释放时，应沿保持的左侧目标方向出招',
    );

    // 4) 沉默到期残留 aimBreak 不吞点击、困圈内钩刺必杀不卡瞄准、援勾与易位空放可见特效回馈
    resetMatchFieldFx();
    const galeMe = createBallBody({ x: 10, y: 6.5, color: 0xe24a4a, team: 'red', hero: 'gale', facingX: 1 });
    applySilence(galeMe, 0.2);
    galeMe.silenceRemain = 0; // 沉默已消退，仅剩 aimBreak 标记尚未消费
    ctl.setHero(galeMe, 'gale');
    pad.sync({ aimingSlot: 0, skillCds: [0, 0, 0, 0], fineTuneOn: false, hero: 'gale', energy: 50 });
    fireOn(btnOf('gale', 1), 'pointerdown', { pointerType: 'touch', button: 0, buttons: 1 });
    fireOn(btnOf('gale', 1), 'pointerup', { pointerType: 'touch', button: 0, buttons: 0 });
    ctl.tick(galeMe, bus.sample(galeMe.x, galeMe.y), 1 / 60, [galeMe]);
    assert(ctl.getAimingSlot() === 1, '二次点击释放：沉默结束后首次点击技能不应被残留 aimBreak 吞掉');

    resetMatchFieldFx();
    const trappedHook = createBallBody({ x: 10, y: 6.5, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1 });
    ctl.setHero(trappedHook, 'hook');
    trappedHook.ultEnergy = ULT_ENERGY_MAX;
    setTrapZone({ ownerId: 99, ownerTeam: 'blue', x: 10, y: 6.5, radius: 2.5, remain: 3 });
    ctl.tick(trappedHook, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 5, confirmRelease: false, cancelAim: false }, 1 / 60, [trappedHook]);
    assert(ctl.getAimingSlot() === 5, '二次点击释放：困圈内点必杀进瞄');
    ctl.tick(trappedHook, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 5, confirmRelease: false, cancelAim: false }, 1 / 60, [trappedHook]);
    assert(ctl.getAimingSlot() === 0, '二次点击释放：困圈内再点必杀受阻时应退出瞄准态而非卡死');

    resetMatchFieldFx();
    const emptyChain = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'chain', facingX: 1 });
    ctl.setHero(emptyChain, 'chain');
    ctl.tick(emptyChain, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 3, confirmRelease: false, cancelAim: false }, 1 / 60, [emptyChain]);
    ctl.tick(emptyChain, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 3, confirmRelease: false, cancelAim: false }, 0.3, [emptyChain]);
    assert(
      ctl.getAimingSlot() === 0 && listChainBursts().length > 0,
      '二次点击释放：链生 3 技能【援勾】空地再次点击释放应生成挥链视觉反馈',
    );

    resetMatchFieldFx();
    const emptyWell = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'well', facingX: 1 });
    ctl.setHero(emptyWell, 'well');
    ctl.tick(emptyWell, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 2, confirmRelease: false, cancelAim: false }, 1 / 60, [emptyWell]);
    ctl.tick(emptyWell, { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 2, confirmRelease: false, cancelAim: false }, 1 / 60, [emptyWell]);
    assert(
      ctl.getAimingSlot() === 0 && listWellBursts().some((b) => b.kind === 'swapLasso'),
      '二次点击释放：井绳 2 技能【易位】空放再次点击释放应生成甩索视觉反馈',
    );

    // 5) MOBA 按住技能滑拖瞄准 → 松手沿拖动方向瞬发；滑入右上红圈 → 松手取消不进冷却
    resetMatchFieldFx();
    bus.reset();
    bus.clearPointer();
    const dragCastMe = createBallBody({ x: 10, y: 6.5, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1, facingY: 0 });
    ctl.setHero(dragCastMe, 'hook');
    pad.sync({ aimingSlot: 0, skillCds: [0, 0, 0, 0], fineTuneOn: false, hero: 'hook', energy: 50 });
    const dragBtn1 = btnOf('hook', 1);
    const d1Rect = dragBtn1.getBoundingClientRect();
    const d1x = d1Rect.left + d1Rect.width / 2;
    const d1y = d1Rect.top + d1Rect.height / 2;
    const wheelEl = host.querySelector<HTMLElement>('.touchSkillWheel');
    fireOn(dragBtn1, 'pointerdown', { pointerType: 'touch', pointerId: 71, button: 0, buttons: 1, clientX: d1x, clientY: d1y });
    ctl.tick(dragCastMe, bus.sample(dragCastMe.x, dragCastMe.y), 1 / 60, [dragCastMe]);
    pad.sync({ aimingSlot: ctl.getAimingSlot(), skillCds: ctl.getSkillCds(), fineTuneOn: false, hero: 'hook', energy: 50 });
    assert(ctl.getAimingSlot() === 1, '滑拖施法：按下 1 技能应进入瞄准');
    fireOn(dragBtn1, 'pointermove', { pointerType: 'touch', pointerId: 71, button: 0, buttons: 1, clientX: d1x, clientY: d1y - 36 });
    assert(!!wheelEl && wheelEl.classList.contains('isOn'), '滑拖施法：拖出死区应显现迷你瞄准轮盘');
    const aimingUp = bus.sample(dragCastMe.x, dragCastMe.y);
    assert(aimingUp.hasAim && aimingUp.aimY < -0.85, '滑拖施法：向上拖动应实时输出 -Y 瞄准方向');
    fireOn(dragBtn1, 'pointerup', { pointerType: 'touch', pointerId: 71, button: 0, buttons: 0, clientX: d1x, clientY: d1y - 36 });
    const releaseSample = bus.sample(dragCastMe.x, dragCastMe.y);
    ctl.tick(dragCastMe, releaseSample, 0, [dragCastMe]);
    assert(
      ctl.getAimingSlot() === 0 &&
        ctl.getSkillCds()[0] > 0 &&
        ctl.getWindup()?.slot === 1 &&
        dragCastMe.facingY < -0.85,
      `滑拖施法：松手应立即沿拖动方向释放技能并进入冷却 (aiming=${ctl.getAimingSlot()}, cd0=${ctl.getSkillCds()[0]}, facingY=${dragCastMe.facingY.toFixed(2)})`,
    );
    assert(!wheelEl?.classList.contains('isOn'), '滑拖施法：松手应隐藏迷你轮盘');

    // 滑入右上红圈取消施法
    ctl.setHero(dragCastMe, 'hook');
    const dragBtn2 = btnOf('hook', 2);
    const d2Rect = dragBtn2.getBoundingClientRect();
    const d2x = d2Rect.left + d2Rect.width / 2;
    const d2y = d2Rect.top + d2Rect.height / 2;
    pad.sync({ aimingSlot: 0, skillCds: ctl.getSkillCds(), fineTuneOn: false, hero: 'hook', energy: 50 });
    fireOn(dragBtn2, 'pointerdown', { pointerType: 'touch', pointerId: 72, button: 0, buttons: 1, clientX: d2x, clientY: d2y });
    ctl.tick(dragCastMe, bus.sample(dragCastMe.x, dragCastMe.y), 1 / 60, [dragCastMe]);
    pad.sync({ aimingSlot: ctl.getAimingSlot(), skillCds: ctl.getSkillCds(), fineTuneOn: false, hero: 'hook', energy: 50 });
    assert(ctl.getAimingSlot() === 2 && !cancelBtn.hidden, '滑拖取消：按下 2 技能应弹出右上红圈取消区');
    const cRect = cancelBtn.getBoundingClientRect();
    const cxCancel = cRect.left + cRect.width / 2;
    const cyCancel = cRect.top + cRect.height / 2;
    fireOn(dragBtn2, 'pointermove', { pointerType: 'touch', pointerId: 72, button: 0, buttons: 1, clientX: cxCancel, clientY: cyCancel });
    assert(cancelBtn.classList.contains('isHot'), '滑拖取消：手指拖入红圈应高亮 isHot');
    fireOn(dragBtn2, 'pointerup', { pointerType: 'touch', pointerId: 72, button: 0, buttons: 0, clientX: cxCancel, clientY: cyCancel });
    ctl.tick(dragCastMe, bus.sample(dragCastMe.x, dragCastMe.y), 1 / 60, [dragCastMe]);
    assert(
      ctl.getAimingSlot() === 0 && ctl.getSkillCds()[1] === 0,
      '滑拖取消：拖入红圈松手应取消施法且不进入冷却',
    );
  } finally {
    resetMatchFieldFx();
    unbind();
    host.remove();
  }
}
