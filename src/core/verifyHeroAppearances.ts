import { Container, Graphics, Sprite } from 'pixi.js';
import { createBallBody } from './ballBody';
import { spearTipPos } from './collisionDamage';
import { BALL_RADIUS, SPEAR_TIP_DIST } from './constants';
import { HERO_IDS, type HeroId } from '../heroes/heroIds';
import { createBallView } from '../render/ballView';
import { getHeroRiderArts, getHeroRiderPack, HERO_RIDER_SPECS } from '../render/heroRiderArt';
import { createHookRiderRunState, stepHookRiderGait } from '../render/hookRiderRun';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function near(a: number, b: number, eps = 1e-5): boolean {
  return Math.abs(a - b) < eps;
}

function runContainerOf(view: ReturnType<typeof createBallView>): Container {
  const found = view.root.children.find(
    (child) => child instanceof Container && !(child instanceof Graphics) && !(child instanceof Sprite),
  );
  if (!(found instanceof Container)) {
    throw new Error('七英雄形象：缺少七层步态 Container');
  }
  return found;
}

/**
 * 七英雄专属正俯视形象自检：
 * 1. 七英雄拥有 7 种互不相同的专属坐骑、7 种体型分类、男女双性别分布与 7 种副手特征；
 * 2. 全部七英雄分层 WebP 贴图均真实加载（坐骑躯干两两不同、骑手红蓝阵营贴图区分、7 层四足结构齐备）；
 * 3. 同一 BallView 动态切换全部七英雄与红蓝阵营时，几何尺寸、关节与贴图即时同步；
 * 4. 坐骑专属步态（如重甲战猪高频短步 vs 黑猎豹大步幅长尾摆）各异，且碰撞圆 R=1.0 与枪尖距 2.24 零偏移。
 */
export function verifyHeroAppearances(): void {
  assert(BALL_RADIUS === 1 && SPEAR_TIP_DIST === 2.24, '七英雄形象：碰撞圆与枪尖距严禁改变');

  const mounts = new Set<string>();
  const builds = new Set<string>();
  const offhands = new Set<string>();
  let maleCount = 0;
  let femaleCount = 0;

  for (const hero of HERO_IDS) {
    const spec = HERO_RIDER_SPECS[hero];
    assert(!!spec && spec.hero === hero, `七英雄形象：${hero} 缺少规格定义`);
    mounts.add(spec.mountKind);
    builds.add(spec.buildClass);
    offhands.add(spec.offhandKind);
    if (spec.riderGender === 'male') {
      maleCount += 1;
    } else {
      femaleCount += 1;
    }
  }

  assert(mounts.size === 10, '十英雄形象：应具备 10 种互不相同的专属坐骑');
  assert(builds.size === 10, '十英雄形象：应具备 10 种互不相同的俯视体型剪影');
  assert(offhands.size === 10, '十英雄形象：应具备 10 种互不相同的副手配置');
  assert(maleCount === 5 && femaleCount === 5, '十英雄形象：应具备男女差异化角色分布（5男5女）');

  // 验证不同坐骑步态调校差异（战野猪步频高于狮鹫，黑猎豹步幅与尾摆大于重甲战猪）
  const boarState = createHookRiderRunState();
  const pantherState = createHookRiderRunState();
  let boarPose = stepHookRiderGait(boarState, {
    vx: 0,
    vy: -8,
    facingX: 0,
    facingY: -1,
    dt: 0.05,
    tuning: HERO_RIDER_SPECS.nail.gait,
  });
  let pantherPose = stepHookRiderGait(pantherState, {
    vx: 0,
    vy: -8,
    facingX: 0,
    facingY: -1,
    dt: 0.05,
    tuning: HERO_RIDER_SPECS.arc.gait,
  });
  for (let i = 0; i < 12; i += 1) {
    boarPose = stepHookRiderGait(boarState, {
      vx: 0,
      vy: -8,
      facingX: 0,
      facingY: -1,
      dt: 0.03,
      tuning: HERO_RIDER_SPECS.nail.gait,
    });
    pantherPose = stepHookRiderGait(pantherState, {
      vx: 0,
      vy: -8,
      facingX: 0,
      facingY: -1,
      dt: 0.03,
      tuning: HERO_RIDER_SPECS.arc.gait,
    });
  }
  assert(boarPose.freq > pantherPose.freq, '七英雄形象：战野猪奔跑步频应高于黑猎豹蹿跃步频');
  assert(
    HERO_RIDER_SPECS.arc.gait.extendMul > HERO_RIDER_SPECS.nail.gait.extendMul,
    '七英雄形象：黑猎豹奔跑步幅应大于重甲战野猪',
  );

  const loadedMap = getHeroRiderArts();
  assert(!!loadedMap, '七英雄形象：专属分层 WebP 资产表应成功加载');

  const bodyTextures = new Set<unknown>();
  const riderBlueTextures = new Set<unknown>();
  const riderRedTextures = new Set<unknown>();

  // 共享同一个 BallView 连续热切全部 7 英雄与红蓝阵营，验证实战选人与换队零残留
  const ball = createBallBody({
    x: 12,
    y: 10,
    color: 0x3d7cf0,
    team: 'blue',
    teamSlot: 1,
    hero: 'hook',
    facingX: 0,
    facingY: -1,
  });
  ball.vx = 0;
  ball.vy = -7;
  const sharedView = createBallView(ball);

  for (const hero of HERO_IDS as readonly HeroId[]) {
    const pack = getHeroRiderPack(hero);
    assert(!!pack && !!pack.run, `七英雄形象：${hero} 分层贴图包应就绪`);
    assert(pack!.spec.bodyTexW === 160 && pack!.spec.bodyTexH === 256, `七英雄形象：${hero} 应统一采用 160×256 手绘分层画幅`);
    assert(pack!.run!.rider !== pack!.run!.riderRed, `七英雄形象：${hero} 红蓝骑手贴图必须区分`);
    bodyTextures.add(pack!.run!.body);
    riderBlueTextures.add(pack!.run!.rider);
    riderRedTextures.add(pack!.run!.riderRed);

    ball.hero = hero;
    ball.team = 'blue';
    ball.color = 0x3d7cf0;
    sharedView.sync(ball, { runDt: 0.032 });

    const runRoot = runContainerOf(sharedView);
    assert(runRoot.visible && runRoot.children.length === 7, `七英雄形象：${hero} 应激活 7 层步态渲染`);
    const bodySpr = runRoot.children[4] as Sprite;
    const riderSpr = runRoot.children[6] as Sprite;
    assert(bodySpr.texture === pack!.run!.body, `七英雄形象：${hero} 蓝方坐骑贴图应匹配`);
    assert(riderSpr.texture === pack!.run!.rider, `七英雄形象：${hero} 蓝方骑手贴图应匹配`);
    assert(near(bodySpr.width, pack!.spec.bodyWorldW, 1e-4), `七英雄形象：${hero} 世界宽度应对齐规格`);

    // 切换红方阵营核对
    ball.team = 'red';
    ball.color = 0xe24a4a;
    sharedView.sync(ball, { runDt: 0.016 });
    assert(riderSpr.texture === pack!.run!.riderRed, `七英雄形象：${hero} 切换红方后骑手应换红装`);
    assert(bodySpr.texture === pack!.run!.bodyRed, `七英雄形象：${hero} 切换红方后坐骑鞍具应同步`);

    // 核对枪尖命中点严格锚在 2.24
    const rootSprites = sharedView.root.children.filter((c): c is Sprite => c instanceof Sprite);
    const tip = spearTipPos(ball);
    assert(
      near(rootSprites[1].position.x, tip.x - ball.x) && near(rootSprites[1].position.y, tip.y - ball.y),
      `七英雄形象：${hero} 枪尖锚点应零误差对齐 SPEAR_TIP_DIST=2.24`,
    );
  }

  assert(bodyTextures.size === 10, '十英雄形象：10 位英雄应加载 10 张互不相同的专属坐骑贴图');
  assert(riderBlueTextures.size === 10, '十英雄形象：10 位英雄应加载 10 张互不相同的蓝方骑手贴图');
  assert(riderRedTextures.size === 10, '十英雄形象：10 位英雄应加载 10 张互不相同的红方骑手贴图');
}
