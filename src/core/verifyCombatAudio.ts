import {
  AUDIO_PREFS_STORAGE_KEY,
  DEFAULT_AUDIO_PREFS,
  loadAudioPrefs,
  normalizeAudioPrefs,
  saveAudioPrefs,
} from '../audio/audioPrefs';
import {
  AUDIO_FAR_CUTOFF_GRID,
  computeSpatialMix,
  createCombatAudio,
  resolveBgmTheme,
} from '../audio/combatAudio';
import { HERO_IDS } from '../heroes/heroIds';
import type { AppVersions } from '../ui/appVersion';
import { createSettingsPanel } from '../ui/settingsPanel';
import { createBallBody } from './ballBody';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function dummyVersions(): AppVersions {
  return {
    getState: () => ({
      entries: [],
      grouped: [],
      history: [],
      installed: null,
      pending: [],
      flash: '',
    }),
    subscribe: () => () => {},
    refresh: async () => {},
    checkUpdate: async () => {},
    applyUpdate: async () => {},
    dispose: () => {},
  };
}

/** 战斗音频系统自检：空间衰减/立体声、偏好持久化、5 套自适应动态配乐状态机、10 英雄技能音色、马蹄节拍与设置面板联动。 */
export function verifyCombatAudio(): void {
  // 0) 玩法到 5 套动态配乐主题的映射校验
  assert(resolveBgmTheme('ironRally') === 'rally', '音频：铁蹄狂飙应匹配 rally 竞速配乐主题');
  assert(
    resolveBgmTheme('royalPinball') === 'arcade' &&
      resolveBgmTheme('bombTag') === 'arcade' &&
      resolveBgmTheme('ringTilt') === 'arcade' &&
      resolveBgmTheme('royalPolo') === 'arcade',
    '音频：弹珠台/炙弹/挑环/马球应匹配 arcade 嘉年华配乐主题',
  );
  assert(
    resolveBgmTheme('ironRoyale') === 'royale' &&
      resolveBgmTheme('bounty8') === 'royale' &&
      resolveBgmTheme('fourTeams') === 'royale',
    '音频：吃鸡/八骑赏金/四军争霸应匹配 royale 暗调决圈配乐主题',
  );
  assert(
    resolveBgmTheme('arenaBrawl') === 'arena' &&
      resolveBgmTheme('eightKill') === 'arena' &&
      resolveBgmTheme('kofDuel') === 'arena' &&
      resolveBgmTheme('pveCh1') === 'arena',
    '音频：经典擂台/八杀/车轮擂/战役应匹配 arena 骑枪战鼓配乐主题',
  );

  // 1) 玩家中心空间混音与远端裁剪
  const selfMix = computeSpatialMix(14, 7, 12, 7, true);
  assert(selfMix.audible && selfMix.gainMul === 1 && selfMix.lowpassHz >= 16000, '音频：玩家本人事件应满动态清晰');

  const leftNear = computeSpatialMix(6, 7, 12, 7, false);
  const rightNear = computeSpatialMix(18, 7, 12, 7, false);
  assert(
    leftNear.audible && leftNear.gainMul > 0.14 && leftNear.gainMul < 0.6 && leftNear.pan < -0.2,
    '音频：左侧近距非玩家事件应适度衰减并偏左声道',
  );
  assert(
    rightNear.audible && rightNear.pan > 0.2 && Math.abs(leftNear.pan + rightNear.pan) < 0.05,
    '音频：右侧近距事件应镜像偏右声道',
  );

  const far = computeSpatialMix(12 + AUDIO_FAR_CUTOFF_GRID + 4, 7, 12, 7, false);
  assert(!far.audible && far.gainMul === 0, '音频：超出远端距离阈值的混战应静音裁剪');

  // 2) 音频偏好钳制与持久化
  const clamped = normalizeAudioPrefs({ sfxEnabled: false, sfxVolume: 2.5, ambienceVolume: -0.4 });
  assert(
    clamped.sfxEnabled === false &&
      clamped.sfxVolume === 1 &&
      clamped.ambienceEnabled === DEFAULT_AUDIO_PREFS.ambienceEnabled &&
      clamped.ambienceVolume === 0,
    '音频：偏好规范化应正确钳制音量边界',
  );

  const prevStorage = typeof window !== 'undefined' && window.localStorage
    ? window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY)
    : null;
  try {
    saveAudioPrefs({ sfxEnabled: true, sfxVolume: 0.7, ambienceEnabled: false, ambienceVolume: 0.45 });
    const loaded = loadAudioPrefs();
    assert(
      loaded.sfxEnabled === true &&
        Math.abs(loaded.sfxVolume - 0.7) < 1e-6 &&
        loaded.ambienceEnabled === false &&
        Math.abs(loaded.ambienceVolume - 0.45) < 1e-6,
      '音频：偏好应可靠写入并从 localStorage 读回',
    );

    // 3) 引擎状态机（5 套动态配乐切档、大厅庭院乐、赛点高潮、静音停振、全 10 英雄技能与马蹄安全执行）
    const audio = createCombatAudio({ sfxEnabled: true, sfxVolume: 0.8, ambienceEnabled: true, ambienceVolume: 0.6 });
    try {
      audio.syncBattleState({ inBattle: false, phase: 'countdown', timeLeft: 3, suddenDeath: false });
      assert(audio.getBgmIntensity() === 'stopped', '音频：默认未启用大厅乐时 BGM 应停振');

      audio.syncBattleState({ inBattle: false, lobbyMusic: true, phase: 'countdown', timeLeft: 0, suddenDeath: false });
      assert(
        audio.getBgmIntensity() === 'lobby' && audio.getBgmTheme() === 'lobby',
        '音频：启用大厅庭院乐时应切入 lobby 鲁特竖琴主题',
      );

      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'countdown', timeLeft: 3, suddenDeath: false });
      assert(audio.getBgmIntensity() === 'stopped', '音频：开赛倒计时期间尚未启动循环战鼓');

      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'playing', timeLeft: 95, suddenDeath: false });
      assert(
        audio.getBgmIntensity() === 'normal' && audio.getBgmTheme() === 'arena',
        '音频：开战后应切入常态 arena 战鼓号角 BGM',
      );

      audio.syncBattleState({ inBattle: true, mode: 'ironRally', phase: 'playing', timeLeft: 90, suddenDeath: false });
      assert(
        audio.getBgmIntensity() === 'normal' && audio.getBgmTheme() === 'rally',
        '音频：铁蹄狂飙常规圈应切入 rally 常态竞速配乐',
      );

      audio.syncBattleState({
        inBattle: true,
        mode: 'ironRally',
        phase: 'playing',
        timeLeft: 90,
        suddenDeath: false,
        climaxEvent: true,
      });
      assert(
        audio.getBgmIntensity() === 'climax' && audio.getBgmTheme() === 'rally',
        '音频：铁蹄狂飙末圈（climaxEvent）即使剩余时间 >20s 也应立即切入高潮升调档',
      );

      audio.syncBattleState({
        inBattle: true,
        mode: 'ironRoyale',
        phase: 'playing',
        timeLeft: 70,
        suddenDeath: false,
      });
      assert(
        audio.getBgmIntensity() === 'normal' && audio.getBgmTheme() === 'royale',
        '音频：铁骑吃鸡搜刮期应切入 royale 悬念配乐',
      );

      audio.syncBattleState({
        inBattle: true,
        mode: 'royalPinball',
        phase: 'playing',
        timeLeft: 70,
        suddenDeath: false,
        climaxEvent: true,
      });
      assert(
        audio.getBgmIntensity() === 'climax' && audio.getBgmTheme() === 'arcade',
        '音频：弹珠台狂热期应切入 arcade 高潮档',
      );

      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'playing', timeLeft: 18, suddenDeath: false });
      assert(audio.getBgmIntensity() === 'climax', '音频：最后 20 秒应切入决胜急促战鼓');

      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'playing', timeLeft: 15, suddenDeath: false, paused: true });
      assert(audio.getBgmIntensity() === 'stopped', '音频：打开设置暂停时应暂停 BGM');

      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'overtime', timeLeft: 30, suddenDeath: true });
      assert(audio.getBgmIntensity() === 'climax', '音频：加时/突然死亡应切入决胜战鼓');

      audio.setPrefs({ ambienceEnabled: false });
      audio.syncBattleState({ inBattle: true, mode: 'arenaBrawl', phase: 'playing', timeLeft: 60, suddenDeath: false });
      assert(audio.getBgmIntensity() === 'stopped', '音频：关闭配乐与马蹄开关后应停振 BGM');

      audio.setPrefs({ ambienceEnabled: true });
      audio.syncBattleState({
        inBattle: true,
        mode: 'arenaBrawl',
        phase: 'result',
        timeLeft: 0,
        suddenDeath: false,
        winner: 'red',
        playerWon: true,
        matchId: 'verify-audio-match-1',
      });
      assert(audio.getBgmIntensity() === 'stopped', '音频：进入结算后应停止循环 BGM');

      // 冒烟测试全部 10 英雄技能音色、差异化普攻音色、马蹄、命中、受击、击破与玩法事件
      assert(HERO_IDS.length === 10, '音频：英雄列表应覆盖全部 10 位骑士');
      const p1 = createBallBody({ x: 10, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism', hp: 60 });
      const b1 = createBallBody({ x: 13, y: 7, color: 0x3b82f6, team: 'blue', hero: 'nail' });
      for (const hero of HERO_IDS) {
        for (const slot of [1, 2, 3, 4] as const) {
          audio.playSkillCast(hero, slot, { x: p1.x, y: p1.y }, true);
        }
        audio.playUltCast(hero, { x: p1.x, y: p1.y }, true);
      }
      audio.playUltReady();
      audio.playHits(
        [
          {
            victimId: b1.id,
            sourceId: p1.id,
            victimLabel: '蓝1',
            sourceLabel: '红1',
            damage: 28,
            knockback: 4,
            relSpeed: 7,
            threshold: 2,
            hitKind: 'basic',
            joustResult: 'win',
            activeRamCrit: true,
            spearReach: true,
          },
          {
            victimId: p1.id,
            sourceId: b1.id,
            victimLabel: '红1',
            sourceLabel: '蓝1',
            damage: 20,
            knockback: 3,
            relSpeed: 5,
            threshold: 2,
            hitKind: 'skill',
          },
        ],
        [p1, b1],
        p1.id,
      );
      audio.playKnockouts(
        [
          {
            victimId: b1.id,
            victimLabel: '蓝1',
            x: b1.x,
            y: b1.y,
            sourceId: p1.id,
            sourceLabel: '红1',
            bountyShutdown: true,
            killerStreak: 3,
            pitKill: true,
          },
        ],
        p1.id,
        { x: p1.x, y: p1.y },
      );
      audio.playWallBounce(true, { x: p1.x, y: p1.y });
      audio.playShield('gain', { x: p1.x, y: p1.y }, true);
      audio.playShield('absorb', { x: p1.x, y: p1.y }, true);
      audio.playHeal({ x: p1.x, y: p1.y }, true);
      audio.playCc('stun', { x: b1.x, y: b1.y }, false);
      audio.playCc('silence', { x: b1.x, y: b1.y }, false);
      audio.playCc('pin', { x: b1.x, y: b1.y }, false);
      audio.playPickup('orb', { x: p1.x, y: p1.y }, true);
      audio.playPickup('megaOrb', { x: p1.x, y: p1.y }, true);
      audio.playPickup('potion', { x: p1.x, y: p1.y }, true);
      audio.playLavaSinge({ x: p1.x, y: p1.y }, true);
      audio.playHookFarPull({ x: p1.x, y: p1.y }, true);
      audio.playModeEvent('goal', true);
      audio.playModeEvent('midpoint', true);
      audio.playModeEvent('respawn', true);
      for (let i = 0; i < 6; i += 1) {
        audio.tickWarhorseFoley({
          dt: 0.12,
          active: true,
          speed: 7.8,
          braking: i === 4,
          wallRebound: i === 5,
        });
      }

      // 4) 设置面板音频控件双向联动
      const host = document.createElement('div');
      document.body.appendChild(host);
      try {
        const settings = createSettingsPanel(host, {
          onRestart: () => {},
          onReload: () => {},
          versions: dummyVersions(),
          audio,
        });
        settings.open();
        const sfxToggle = host.querySelector<HTMLButtonElement>('[data-audio-toggle="sfx"]');
        const ambToggle = host.querySelector<HTMLButtonElement>('[data-audio-toggle="ambience"]');
        const sfxRange = host.querySelector<HTMLInputElement>('[data-audio-range="sfx"]');
        assert(!!sfxToggle && !!ambToggle && !!sfxRange, '音频设置：常规页应渲染战斗音效与战鼓马蹄开关滑条');
        ambToggle!.click();
        assert(audio.getPrefs().ambienceEnabled === false, '音频设置：点击战鼓与马蹄开关应立即关闭氛围层');
        sfxToggle!.click();
        assert(audio.isMuted() === true, '音频设置：点击战斗音效开关应立即静音');
        sfxToggle!.click();
        assert(audio.isMuted() === false, '音频设置：再次点击应恢复战斗音效');
      } finally {
        host.remove();
      }
    } finally {
      audio.dispose();
    }
  } finally {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (prevStorage === null) {
        window.localStorage.removeItem(AUDIO_PREFS_STORAGE_KEY);
      } else {
        window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, prevStorage);
      }
    }
  }
}
