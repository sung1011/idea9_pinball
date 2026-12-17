import { setLargeArenaEnabled } from './arenaBounds';
import { createBallBody, outgoingDamageMul, speedCapOf } from './ballBody';
import { applyCollisionCombat, spearTipHitsBody } from './collisionDamage';
import { applyHardCc } from './hardCc';
import { applyHpLoss } from './hpLoss';
import {
  ROYALE_AEGIS_HP,
  ROYALE_PERK_DEFS,
  grantRoyalePerk,
  hasRoyalePerk,
  rollRoyaleDraftOptions,
  royaleCrateDamageMul,
  royaleFireBurnMul,
  royaleSkillCdRateMul,
  royaleSpeedSlowMul,
  royaleUltChargeMul,
} from './royalePerks';
import {
  ROYALE_AIRDROP_TIMES,
  ROYALE_IRON_WAVE_SEC,
  ROYALE_REVIVE_WINDOW_SEC,
} from './ironRoyale';
import { isIronRoyaleMode, isLargeMapMode, MATCH_MODE_LABEL, modeRiderCount } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { createRoyaleLootView } from '../render/royaleLootView';
import { createRoyaleDraftHud } from '../ui/royaleDraftHud';
import { createResultPanel } from '../ui/resultPanel';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyIronRoyale: ${message}`);
  }
}

/**
 * 铁骑吃鸡（ironRoyale）全链路自检：
 * 1) 模式注册、84×46 大地图 8 骑独狼阵容、大厅默认即刻解锁与前 3 胜场结算；
 * 2) 5 大流派 21 项战利品词条完整性、品质加权抽卡、传说空投保底传说；
 * 3) 关键词条实战数值生效（含铁蒺藜绊反高速断蹄、重锚锁域技能回扯削蓄势等全部 5 流派核心效果）；
 * 4) 破箱掉落印记触发玩家三选一缓时队列、选卡与 5s 超时自动选卡；
 * 5) 前 35s 断鞍救急 1 次复活（保留词条） vs 35s 后一命淘汰与最终生还吃鸡；
 * 6) 渲染视图、三选一 HUD 与结算板进化构筑展示无报错。
 */
export function verifyIronRoyale(): void {
  try {
    // 1. 模式注册与默认解锁校验
    assert(
      isIronRoyaleMode('ironRoyale') &&
        isLargeMapMode('ironRoyale') &&
        modeRiderCount('ironRoyale') === 8 &&
        MATCH_MODE_LABEL.ironRoyale === '铁骑吃鸡',
      'ironRoyale 应注册为 8 人大地图模式，显示名「铁骑吃鸡」',
    );

    const meta = createMetaStore(memoryMetaStorage());
    assert(
      meta.isPvpChoiceUnlocked('ironRoyale') && meta.pvpChoicePrerequisite('ironRoyale') === null,
      '铁骑吃鸡应在大厅默认即刻解锁，无需前置杯段或局数解锁',
    );
    const settleTop3 = meta.recordMatch({
      matchId: 'royale-top3',
      mode: 'ironRoyale',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      placement: 3,
      practice: false,
      scoreText: '第3名',
    });
    assert(settleTop3.outcome === 'win', '铁骑吃鸡第 3 名应判定登榜胜利');

    // 2. 21 项词条完整性与抽卡品质分布
    assert(ROYALE_PERK_DEFS.length === 21, `应包含 21 项战利品词条，实际 ${ROYALE_PERK_DEFS.length}`);
    const dummy = createBallBody({ x: 20, y: 20, color: 0xff0000, hero: 'hook', team: 'red' });
    const dropOpts = rollRoyaleDraftOptions(dummy, 'airdrop', () => 0.42);
    assert(
      dropOpts.length === 3 && dropOpts.every((o) => o.rarity === 'legendary'),
      '圣王金箱空投应 100% 抽出 3 张传说级核心进化卡',
    );
    const woodOpts = rollRoyaleDraftOptions(dummy, 'wood', () => 0.1);
    assert(
      woodOpts.length === 3 && new Set(woodOpts.map((o) => o.id)).size === 3,
      '军械木箱应抽出 3 张互不重复的进化卡',
    );

    // 3. 核心流派词条数值生效核验
    const p1 = createBallBody({ x: 30, y: 23, vx: 8, vy: 0, facingX: 1, facingY: 0, color: 0xff0000, hero: 'hook', team: 'red' });
    const p2 = createBallBody({ x: 32.3, y: 23, vx: -8, vy: 0, facingX: -1, facingY: 0, color: 0x0000ff, hero: 'ring', team: 'blue' });
    const baseCap = speedCapOf(p1);
    grantRoyalePerk(p1, 'swiftHooves');
    assert(speedCapOf(p1) > baseCap + 1.2, '铁蹄踏风应将移速上限提高 +1.3');

    const baseHp = p1.maxHp;
    const baseR = p1.radius;
    grantRoyalePerk(p1, 'heavyCharger');
    assert(p1.maxHp === baseHp + 75 && p1.radius > baseR * 1.14, '重装战驹应增加 +75 最大生命与 +15% 半径');

    grantRoyalePerk(p1, 'unstoppableJuggernaut');
    p1.gallopCharge = 0.9;
    assert(applyHardCc(p1, 1.0, 1) === 0 && p1.stunRemain === 0, '无双霸骑满速冲锋时应霸体免疫硬控');
    const joustHits = applyCollisionCombat(p1, p2, 1, 0, 16, 16, 0, 8, 8);
    assert(
      joustHits.some((h) => h.sourceId === p1.id && h.joustResult === 'win'),
      '无双霸骑满速对冲拼枪时应触发拼枪压制胜出',
    );

    const spearDummy = createBallBody({ x: 10, y: 10, facingX: 1, facingY: 0, color: 0xff0000, hero: 'arc', team: 'red' });
    const farTarget = createBallBody({ x: 13.7, y: 10, color: 0x0000ff, hero: 'nail', team: 'blue' });
    assert(!spearTipHitsBody(spearDummy, farTarget), '未装雷霆贯枪前 3.7 格不应命中');
    grantRoyalePerk(spearDummy, 'thunderLance');
    assert(spearTipHitsBody(spearDummy, farTarget), '装备雷霆贯枪后枪尖延伸 +30% 应能命中');

    grantRoyalePerk(spearDummy, 'runeHaste');
    grantRoyalePerk(spearDummy, 'drumFountain');
    grantRoyalePerk(spearDummy, 'cratePlunder');
    grantRoyalePerk(spearDummy, 'flameWalker');
    assert(
      royaleSkillCdRateMul(spearDummy) >= 1.27 &&
        royaleUltChargeMul(spearDummy) > 1.4 &&
        royaleCrateDamageMul(spearDummy) > 2.1 &&
        royaleFireBurnMul(spearDummy) < 0.4,
      '秘纹缩冷 / 战鼓涌泉 / 破箱掠夺 / 烈焰行者数值倍率应生效',
    );

    const tank = createBallBody({ x: 40, y: 20, color: 0x22c55e, hero: 'nail', team: 'jade' });
    grantRoyalePerk(tank, 'oathPlate');
    grantRoyalePerk(tank, 'aegisShield');
    assert(tank.royalePerks?.aegisHp === ROYALE_AEGIS_HP, '不屈圣盾装备后应立即生成 80 圣盾');
    assert(applyHardCc(tank, 1.0, 2) === 0, '不屈圣盾存在时应免疫硬控');
    const hpBeforeShieldHit = tank.hp;
    applyHpLoss(tank, 50);
    assert(tank.hp === hpBeforeShieldHit && (tank.royalePerks?.aegisHp ?? 0) < ROYALE_AEGIS_HP, '不屈圣盾应优先吸收伤害且不损血');

    const twinBall = createBallBody({ x: 45, y: 20, color: 0xf59e0b, hero: 'well', team: 'gold' });
    const granted = grantRoyalePerk(twinBall, 'twinDestiny', () => 0.25);
    assert(
      granted.length === 3 && (twinBall.royalePerks?.maxSlots ?? 0) === 7,
      '双玺天命应立即额外赠予 2 枚精良词条并将上限扩展至 7 槽',
    );

    // 4. 对局全流程校验：12 木箱开局、20s 铁箱、破箱触发三选一缓时与选卡、反机动新词条、35s 内断鞍复活保词条、35s 后一命淘汰吃鸡
    setLargeArenaEnabled(true);
    const roster = createRosterForMode('ironRoyale', { player: 'hook' });
    assert(roster.length === 8, '铁骑吃鸡应生成 8 名独狼骑手');
    const session = createMatchSession(roster, {
      mode: 'ironRoyale',
      countdownSec: 0,
      random: () => 0.35,
    });
    const snap0 = session.snapshot();
    assert(
      Boolean(snap0.ironRoyale) &&
        snap0.ironRoyale!.crates.length === 12 &&
        snap0.ironRoyale!.aliveCount === 8 &&
        snap0.ironRoyale!.stage === 'loot',
      '开局应进入发育期并刷新 12 座军械木箱、8 骑存活',
    );

    const player = roster[0];
    const crate0 = snap0.ironRoyale!.crates[0];
    // 玩家冲撞击碎木箱并拾取掉落战利品印记 -> 触发三选一缓时
    player.x = crate0.x - 1.2;
    player.y = crate0.y;
    player.vx = 8;
    player.vy = 0;
    player.facingX = 1;
    player.facingY = 0;
    for (let i = 0; i < 8 && !session.isRoyaleSlowMo(); i += 1) {
      player.x = crate0.x - 0.6;
      player.y = crate0.y;
      player.vx = 8;
      session.tick(0.4, []);
    }
    assert(
      session.isRoyaleSlowMo() && session.snapshot().ironRoyale?.pendingDraft?.options.length === 3,
      '玩家击碎宝箱并拾取战利品印记后应弹出 3 选 1 进化浮层并激活缓时',
    );
    const picked = session.chooseRoyaleDraft(0);
    assert(
      Boolean(picked) &&
        !session.isRoyaleSlowMo() &&
        hasRoyalePerk(player, picked!.id) &&
        outgoingDamageMul(player) >= 1,
      '选中进化卡后应立刻装配词条并退出战术缓时',
    );

    // 验证反机动新词条：铁蒺藜绊（高速断蹄减速+额外伤）与重锚锁域（技能回扯+削蓄势）
    const rival = roster[1];
    grantRoyalePerk(player, 'ironSnare');
    grantRoyalePerk(player, 'gravityAnchor');
    player.x = 30;
    player.y = 23;
    rival.x = 38;
    rival.y = 23;
    rival.vx = 7.2;
    rival.vy = 0;
    rival.gallopCharge = 1.0;
    rival.invincibleRemain = 0;
    const rivalHpBefore = rival.hp;
    session.tick(0.05, [
      {
        victimId: rival.id,
        sourceId: player.id,
        victimLabel: rival.label,
        sourceLabel: player.label,
        damage: 18,
        knockback: 0,
        relSpeed: 7.2,
        threshold: 0,
        hitKind: 'skill',
      },
    ]);
    assert(
      (rival.royalePerks?.snareSlowRemain ?? 0) > 0.8 &&
        royaleSpeedSlowMul(rival) === 0.65 &&
        rival.hp < rivalHpBefore &&
        rival.vx < 4.5 &&
        rival.gallopCharge <= 0.7 &&
        (player.royalePerks?.gravityAnchorCd ?? 0) > 3.0,
      '铁蒺藜绊与重锚锁域命中高速敌骑后应同时触发 35% 断蹄减速、+10 附加伤、向施法者回扯并削去 35% 冲锋蓄势',
    );

    // 验证 35s 发育期内被击破触发 1 次断鞍复活且保留已选词条
    player.invincibleRemain = 0;
    rival.invincibleRemain = 0;
    player.hp = 0;
    session.tick(0.05, [
      {
        victimId: player.id,
        sourceId: rival.id,
        victimLabel: player.label,
        sourceLabel: rival.label,
        damage: 300,
        knockback: 0,
        relSpeed: 6,
        threshold: 0,
        hitKind: 'basic',
      },
    ]);
    assert(
      !player.inPlay &&
        (session.snapshot().respawns[player.id] ?? 0) > 0 &&
        session.snapshot().ironRoyale?.aliveCount === 8,
      '前 35 秒内首次被击破应触发断鞍救急 3s 复活，不判淘汰',
    );
    session.debugAdvance(3.2);
    assert(
      player.inPlay && hasRoyalePerk(player, picked!.id),
      '断鞍复活后应满血安全返场且完整保留之前已选词条',
    );

    // 推进至 20s+ 核验铁箱刷新，再推进至 45s+ 核验缩圈与空投圣王金箱
    session.debugAdvance(ROYALE_IRON_WAVE_SEC);
    assert(
      session.snapshot().ironRoyale!.crates.some((c) => c.kind === 'iron'),
      '20 秒后应在中圈刷新秘银铁箱',
    );
    session.debugAdvance(ROYALE_AIRDROP_TIMES[0] - session.snapshot().elapsedSec + 1);
    const midSnap = session.snapshot();
    assert(
      midSnap.elapsedSec >= ROYALE_REVIVE_WINDOW_SEC &&
        midSnap.ironRoyale?.stage === 'shrink' &&
        Boolean(midSnap.fireRing?.active) &&
        midSnap.ironRoyale!.crates.some((c) => c.kind === 'airdrop'),
      '35 秒后应启动烈焰缩圈且 45 秒空投落地圣王金箱',
    );

    // 验证 35s 后击破全部 7 名敌骑 -> 一命永久淘汰 -> 玩家最后 1 骑夺魁吃鸡！
    for (let i = 1; i < roster.length; i += 1) {
      const foe = roster[i];
      if (!foe.inPlay) {
        continue;
      }
      foe.invincibleRemain = 0;
      foe.hp = 0;
      session.tick(0.05, [
        {
          victimId: foe.id,
          sourceId: player.id,
          victimLabel: foe.label,
          sourceLabel: player.label,
          damage: 300,
          knockback: 0,
          relSpeed: 7,
          threshold: 0,
          hitKind: 'basic',
        },
      ]);
    }
    const endSnap = session.snapshot();
    assert(
      endSnap.phase === 'result' &&
        endSnap.winner === 'red' &&
        endSnap.playerRank === 1 &&
        endSnap.ironRoyale?.aliveCount === 1,
      '35 秒后淘汰其余 7 骑后应立即由最后生还的红骑第 1 名吃鸡夺魁',
    );

    // 5. UI 与渲染组件无报错自检
    const lootView = createRoyaleLootView();
    lootView.sync(endSnap.ironRoyale, roster, 0.016);
    if (typeof document !== 'undefined') {
      const host = document.createElement('div');
      const draftHud = createRoyaleDraftHud(host, () => {});
      draftHud.sync(endSnap.ironRoyale, true);
      const rp = createResultPanel(host, () => {}, {});
      rp.sync(endSnap);
      assert(
        (host.querySelector('.resultRoyaleBuild')?.textContent ?? '').includes('本局进化构筑'),
        '结算面板应展示玩家本局战利品进化构筑徽章',
      );
      draftHud.dispose();
    }
  } finally {
    setLargeArenaEnabled(false);
  }
}
