import { createActionBus } from '../input/actionBus';
import { createPlayerControl } from '../input/playerControl';
import { setLargeArenaEnabled } from './arenaBounds';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode, isTutorialMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { META_SAVE_KEY, createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import type { CombatTechSnapshot } from './techIds';
import {
  TUT_SHOVE_BARREL_X,
  TUT_SHOVE_PLAYER_X,
  TUT_SHOVE_SHIELD_X,
} from './pveTutorial';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveTutorial] ${msg}`);
  }
}

const FULL_TUTORIAL_TECHS: CombatTechSnapshot = {
  pull: true,
  stab: true,
  shove: true,
  brake: true,
  ringGlow: true,
  nailArmor: true,
  chainShield: true,
  arcStep: true,
  wellBlast: true,
  mirrorReflect: true,
};

export function verifyPveTutorial(): void {
  // 1. 模式谓词与初始号（新档 / 老档迁移 / 初始化）引导标记校验
  assert(
    isTutorialMode('pveTutorial') && isPveMode('pveTutorial') && !isLargeMapMode('pveTutorial'),
    'pveTutorial 应识别为单屏 24×20 PvE 新手引导模式',
  );

  const freshMem = memoryMetaStorage();
  const freshMeta = createMetaStore(freshMem);
  assert(
    freshMeta.getState().tutorialCompleted === false &&
      freshMeta.isTutorialNew() &&
      freshMeta.unlockedHeroes().join('/') === 'hook' &&
      freshMeta.isHeroUnlocked('hook') &&
      !freshMeta.isHeroUnlocked('ring') &&
      freshMeta.isPvpUnlocked() &&
      freshMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !freshMeta.isPveUnlocked(),
    '全新初始号默认应标记 tutorialCompleted=false 且 isTutorialNew=true，初始解锁【钩刺】与「破阵擂台」',
  );
  freshMeta.markTutorialSeen();
  assert(!freshMeta.isTutorialNew(), '点击新手引导入口后 isTutorialNew 应变为 false');
  freshMeta.completeTutorial();
  assert(
    freshMeta.getState().tutorialCompleted === true &&
      !freshMeta.isTutorialNew() &&
      freshMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !freshMeta.isPveUnlocked(),
    '完成引导后应持久化 tutorialCompleted=true，且须完成 1 局「破阵擂台」才开启 PvE 与皇家马球',
  );
  const reloadedV8 = createMetaStore(freshMem);
  assert(reloadedV8.getState().tutorialCompleted === true, '同纪元存档刷新后应保留 tutorialCompleted=true');

  freshMeta.resetToNewSave();
  assert(
    freshMeta.getState().tutorialCompleted === false &&
      freshMeta.isTutorialNew() &&
      freshMeta.unlockedHeroes().join('/') === 'hook' &&
      freshMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !freshMeta.isPveUnlocked(),
    'GM 初始化回到初始号后应重置 tutorialCompleted=false、恢复新手引导 New 提示并仅解锁钩刺与破阵擂台',
  );

  // 全服账号初始化校验：低于 v10 的历史存档（含 v9）一律清空并重置为初始号
  const legacyMem = memoryMetaStorage({
    [META_SAVE_KEY]: JSON.stringify({
      version: 9,
      trophies: 680,
      bestTrophies: 680,
      gold: 200,
      wins: 12,
      unlockedHeroes: ['hook', 'ring', 'nail'],
      playedPvpModes: ['eightKill', 'fourTeams'],
      pveRecords: {
        ch1_hook: { clears: 1, bestGrade: 'S', bestTimeSec: 88, urgentClears: 1 },
      },
      tutorialCompleted: true,
    }),
  });
  const resetOldMeta = createMetaStore(legacyMem);
  assert(
    resetOldMeta.getState().trophies === 0 &&
      resetOldMeta.getState().gold === 0 &&
      resetOldMeta.unlockedHeroes().join('/') === 'hook' &&
      !resetOldMeta.isHeroUnlocked('ring') &&
      resetOldMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !resetOldMeta.isPveUnlocked() &&
      resetOldMeta.getState().tutorialCompleted === false &&
      resetOldMeta.isTutorialNew(),
    '低于 v10 的旧账号加载时应自动清空旧进度并初始化为 0 杯 0 金币、仅解锁钩刺与破阵擂台并恢复新手引导 New 标记',
  );

  // 2. 六幕钩刺实战场景 + 键盘 1/2/3/4/5 与鼠标配合全流程模拟
  setLargeArenaEnabled(false);
  setArenaPillarsEnabled(false);
  setEightKillPostsEnabled(false);
  setRoyalPoloPostsEnabled(false);
  resetMatchFieldFx();

  try {
    const balls = createRosterForMode('pveTutorial');
    const session = createMatchSession(balls, { mode: 'pveTutorial', countdownSec: 0 });
    const player = balls[0];
    assert(player.hero === 'hook', '新手引导必须强制指定英雄【钩刺】');

    const bus = createActionBus();
    const control = createPlayerControl('hook', {
      techs: () => FULL_TUTORIAL_TECHS,
    });

    const stepFrame = (dt = 1 / 60): void => {
      const snap = session.snapshot();
      const sample = bus.sample(player.x, player.y);
      const skillHits =
        snap.phase === 'playing'
          ? control.tick(player, sample, dt, balls)
          : control.tick(player, sample, dt, balls, { skills: false, steer: false });
      const phys = stepPhysics(balls, dt, {
        stalls: snap.stallsOn ? snap.stalls : [],
        pveGateX: session.pveGateBarrierX(),
      });
      skillHits.push(...control.afterPhysics(player, dt, balls, phys.wallHitIds.includes(player.id)));
      session.tick(dt, [...phys.hits, ...skillHits]);
      session.takeExtraHits();
      session.takeKnockouts();
      session.takeBountyFloats();
      session.takePotionHeals();
      if (!control.getCaster().isHardBusy() && !control.getCaster().isDisplacing() && !control.isBraking()) {
        control.capSkillCd(1, 0.8);
        control.capSkillCd(2, 0.8);
        control.capSkillCd(3, 0.8);
        control.capSkillCd(4, 0.8);
      }
    };

    const runUntil = (pred: () => boolean, maxSec: number, label: string): void => {
      const maxSteps = Math.ceil(maxSec * 60);
      for (let i = 0; i < maxSteps; i += 1) {
        if (pred()) {
          return;
        }
        stepFrame(1 / 60);
      }
      const alive = balls
        .filter((b) => b.inPlay && b.id !== player.id)
        .map((b) => `${b.pveRole}@(${b.x.toFixed(1)},${b.y.toFixed(1)})hp=${b.hp.toFixed(0)}`)
        .join(', ');
      assert(
        pred(),
        `超时未达成教学步骤：${label}（当前幕=${session.snapshot().pve?.act}, player=(${player.x.toFixed(1)},${player.y.toFixed(1)}), alive=[${alive}]）`,
      );
    };

    // 开场无马厩倒计时，直接进入第 1 课：鼠标控马
    const snap0 = session.snapshot();
    assert(
      snap0.phase === 'playing' &&
        snap0.pve?.act === 'tut_move' &&
        snap0.pve.tutorial?.stepIndex === 0 &&
        snap0.pve.tutorial.keySlot === 0,
      '新手引导开场应无倒计时，直接进入第 1/6 课【鼠标控马】',
    );

    // Lesson 1: 鼠标移向草人靶桩，提速冲撞击碎草人靶桩
    const dummy1 = balls.find((b) => b.inPlay && b.pveRole === 'strawDummy');
    assert(Boolean(dummy1), '第 1 课场上应存在草人靶桩');
    bus.setPointerLogical(dummy1!.x + 3, dummy1!.y);
    runUntil(() => session.snapshot().pve?.act === 'tut_skill1', 4.0, '第 1 课击碎草人靶桩');

    // Lesson 2: 按 [1] 开启钩矛瞄准 -> 右键取消无冷却 -> 再按 [1] + 左键越过前排三盾钩中后排战鼓靶
    assert(
      session.snapshot().pve?.tutorial?.keySlot === 1,
      '第 2 课应聚焦快捷键 [1] 钩矛',
    );
    const shields2 = balls.filter((b) => b.inPlay && b.pveRole === 'shield');
    const drummer2 = balls.find((b) => b.inPlay && b.pveRole === 'drummer');
    assert(shields2.length === 3 && Boolean(drummer2), '第 2 课应布置 3 名重盾人偶与 1 座后排战鼓靶');

    bus.setPointerLogical(drummer2!.x, drummer2!.y);
    bus.pushSkill(1);
    stepFrame();
    assert(control.getAimingSlot() === 1, '按下键盘 [1] 后应进入 1·钩矛 瞄准态');

    bus.pushCancel();
    stepFrame();
    assert(
      control.getAimingSlot() === 0 && control.getSkillCds()[0] === 0,
      '鼠标右键取消瞄准后应退出瞄准且不消耗技能冷却',
    );

    bus.setPointerLogical(drummer2!.x, drummer2!.y);
    bus.pushSkill(1);
    stepFrame();
    assert(control.getAimingSlot() === 1, '再次按 [1] 应重新进入钩矛瞄准');
    bus.pushRelease();
    runUntil(() => session.snapshot().pve?.act === 'tut_skill2', 3.5, '第 2 课 [1]+左键 钩矛越盾斩鼓');

    // Lesson 3: 按 [2] + 左键 释放扇形三连刺横扫近身三具轻甲靶
    assert(session.snapshot().pve?.tutorial?.keySlot === 2, '第 3 课应聚焦快捷键 [2] 连刺');
    const minions3 = balls.filter((b) => b.inPlay && b.pveRole === 'minion');
    assert(minions3.length === 3, '第 3 课应贴身包围 3 具近卫轻甲靶');
    runUntil(() => control.getSkillCds()[1] <= 0 && !control.getCaster().isHardBusy(), 1.2, '等待连刺就绪');
    bus.setPointerLogical(player.x + 6, player.y);
    bus.pushSkill(2);
    stepFrame();
    assert(control.getAimingSlot() === 2, '按下键盘 [2] 后应进入 2·连刺 扇形瞄准态');
    bus.pushRelease();
    runUntil(() => session.snapshot().pve?.act === 'tut_skill3', 3.5, '第 3 课 [2]+左键 连刺清扫三靶');

    // Lesson 4: 按 [3] + 左键 释放盾冲将玄铁塔盾靶猛推撞向爆炎火药桶同归于尽
    assert(session.snapshot().pve?.tutorial?.keySlot === 3, '第 4 课应聚焦快捷键 [3] 盾冲');
    const shield4 = balls.find((b) => b.inPlay && b.pveRole === 'shield');
    const barrel4 = balls.find((b) => b.inPlay && b.pveRole === 'barrel');
    assert(Boolean(shield4) && Boolean(barrel4), '第 4 课应布置玄铁塔盾靶与后方爆炎火药桶');
    assert(
      Math.abs(player.x - TUT_SHOVE_PLAYER_X) < 0.2 &&
        shield4!.x - player.x >= 6.0 &&
        barrel4!.x - shield4!.x >= 10.0 &&
        Math.abs(barrel4!.x - TUT_SHOVE_BARREL_X) < 0.1 &&
        Math.abs(shield4!.x - TUT_SHOVE_SHIELD_X) < 0.1,
      `第 4 课玩家、玄铁塔盾靶与爆炎火药桶之间应拉开充足反应与滑行距离 (player=${player.x}, shield=${shield4!.x}, barrel=${barrel4!.x})`,
    );

    // 验证：不放 3 技能直接骑马冲撞塔盾靶 1.2s + 误放 2 技能【连刺】，塔盾稳扎原地且绝不误通关
    bus.setPointerLogical(barrel4!.x, barrel4!.y);
    for (let i = 0; i < 72; i += 1) {
      stepFrame();
    }
    assert(
      session.snapshot().pve?.act === 'tut_skill3' && Math.abs(shield4!.x - TUT_SHOVE_SHIELD_X) < 1e-4,
      '第 4 课未点击 3 技能仅靠骑马冲撞时，玄铁塔盾靶应纹丝不动且绝不自动完成',
    );
    runUntil(() => control.getSkillCds()[1] <= 0 && !control.getCaster().isHardBusy(), 1.2, '等待 2 技能对照测试');
    bus.setPointerLogical(shield4!.x, shield4!.y);
    bus.pushSkill(2);
    stepFrame();
    bus.pushRelease();
    for (let i = 0; i < 28; i += 1) {
      stepFrame();
    }
    assert(
      session.snapshot().pve?.act === 'tut_skill3' && Math.abs(shield4!.x - TUT_SHOVE_SHIELD_X) < 1e-4,
      '第 4 课误用非 3 技能（如 2 技能连刺）命中塔盾靶时，同样不应推动塔盾或误通关',
    );

    runUntil(() => control.getSkillCds()[2] <= 0 && !control.getCaster().isHardBusy(), 1.2, '等待盾冲就绪');
    bus.setPointerLogical(barrel4!.x, barrel4!.y);
    bus.pushSkill(3);
    stepFrame();
    assert(control.getAimingSlot() === 3, '按下键盘 [3] 后应进入 3·盾冲 瞄准态');
    bus.pushRelease();
    runUntil(() => session.snapshot().pve?.act === 'tut_skill4', 3.5, '第 4 课 [3]+左键 盾冲推盾引爆火药桶');

    // Lesson 5: 按 [4] + 左键 急刹蓄势，蓄满后支持直接点 [鼠标左键] 破甲弹射撞碎重装玄甲靶
    assert(session.snapshot().pve?.tutorial?.keySlot === 4, '第 5 课应聚焦快捷键 [4] 蓄势');
    const heavy5 = balls.find((b) => b.inPlay && b.pveRole === 'heavyDummy');
    assert(Boolean(heavy5), '第 5 课应布置重装玄甲靶');
    runUntil(() => control.getSkillCds()[3] <= 0 && !control.getCaster().isHardBusy(), 1.2, '等待蓄势就绪');
    bus.setPointerLogical(heavy5!.x, heavy5!.y);
    bus.pushSkill(4);
    stepFrame();
    assert(control.getAimingSlot() === 4, '按下键盘 [4] 后应进入 4·蓄势 瞄准态');
    bus.pushRelease();
    stepFrame();
    assert(control.isBraking(), '[4]+左键确认后应进入驻马急刹蓄势态');
    // 蓄力约 0.36 秒后用鼠标左键直接弹射破甲出枪
    for (let i = 0; i < 22; i += 1) {
      bus.setPointerLogical(heavy5!.x, heavy5!.y);
      stepFrame();
    }
    bus.setPointerLogical(heavy5!.x, heavy5!.y);
    bus.pushRelease();
    runUntil(() => session.snapshot().pve?.act === 'tut_skill5', 3.5, '第 5 课 [4]+左键急刹蓄势+左键弹射破玄甲');

    // Lesson 6: 必杀能量自动充满 100，按 [5] + 左键 释放必杀·三步崩枪贯穿整排铁卫与校场统领靶毕业！
    const snap5 = session.snapshot();
    assert(
      snap5.pve?.tutorial?.keySlot === 5 && player.ultEnergy >= 99.9,
      '第 6 课应自动充满 100 必杀能量并聚焦快捷键 [5] 三步崩枪',
    );
    const boss6 = balls.find((b) => b.inPlay && b.pveRole === 'boss');
    assert(Boolean(boss6), '第 6 课纵列末端应布置校场统领靶');
    runUntil(() => !control.getCaster().isHardBusy(), 1.0, '等待角色空闲准备开大');
    bus.setPointerLogical(boss6!.x, boss6!.y);
    bus.pushSkill(5);
    stepFrame();
    assert(control.getAimingSlot() === 5, '按下键盘 [5] 后应进入 5·必杀·三步崩枪 瞄准态');
    bus.pushRelease();
    runUntil(
      () => session.snapshot().phase === 'result' && session.snapshot().winner === 'red',
      6.5,
      '第 6 课 [5]+左键 三步崩枪一枪贯穿纵列靶阵通关',
    );
    assert(
      session.snapshot().pve?.cleared === true,
      '完成第 6 课必杀贯穿后新手引导应判定通关礼成',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
    setArenaPillarsEnabled(true);
    setEightKillPostsEnabled(false);
    setRoyalPoloPostsEnabled(false);
  }
}
