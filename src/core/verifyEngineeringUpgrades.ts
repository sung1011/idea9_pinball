import {
  POLL_MS,
  createAppVersions,
  parseLatestVersion,
} from '../ui/appVersion';
import {
  FIXED_SIM_DT,
  MAX_FIXED_SUBSTEPS,
  createFixedTimestep,
} from './fixedTimestep';
import { createMatchSession, createRosterForMode } from './matchSession';
import {
  META_SAVE_KEY,
  META_SAVE_VERSION,
  SAVE_DEBOUNCE_MS,
  SAVE_EXPORT_FORMAT,
  createDebouncedMetaStorage,
  createMetaStore,
  memoryMetaStorage,
} from './metaSave';
import {
  formatBalanceReport,
  runHeroBalanceSimulation,
} from './balanceSimulator';
import { computeOnboardingProfile } from './onboardingStage';
import { stepPhysics } from './physicsStep';
import {
  isSwRegistrationEligible,
  resolveSwCacheStrategy,
} from './pwaRegister';
import { createSeededRng, deriveSubSeed, setDefaultRngSeed } from './rng';
import { createSimpleBot } from './simpleBot';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`[verifyEngineeringUpgrades] ${message}`);
  }
}

export async function verifyEngineeringUpgradesAsync(): Promise<void> {
  // 1. P0-1: latest.json lightweight polling + on-demand versions.json
  assert(POLL_MS === 60_000, `POLL_MS 应为 60000ms（实际 ${POLL_MS}）`);
  assert(
    parseLatestVersion({ id: 'v0.0.168-opt', version: '0.0.168', date: '2026-12-26' })?.version ===
      '0.0.168',
    'parseLatestVersion 应解析合法指针',
  );

  let latestHits = 0;
  let versionsHits = 0;
  let visible = true;
  let acked: string | null = 'v0.0.168-opt';

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('latest.json')) {
      latestHits += 1;
      return new Response(
        JSON.stringify({ id: 'v0.0.168-opt', version: '0.0.168', date: '2026-12-26' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('versions.json')) {
      versionsHits += 1;
      return new Response(
        JSON.stringify([
          { id: 'v0.0.168-opt', version: '0.0.168', date: '2026-12-26', summary: '工程升级' },
          { id: 'v0.0.167-prev', version: '0.0.167', date: '2026-12-19', summary: '旧版' },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  const versionsApi = createAppVersions({
    autoStart: false,
    fetchFn: mockFetch,
    readAckedFn: () => acked,
    writeAckedFn: (id) => {
      acked = id;
    },
    isPageVisible: () => visible,
  });

  // 已是最新版本时：只请求 latest.json，绝不请求 105KB versions.json
  await versionsApi.refresh();
  assert(latestHits === 1 && versionsHits === 0, `已是最新时不该拉取 versions.json (latest=${latestHits}, versions=${versionsHits})`);
  assert(versionsApi.getState().pending.length === 0, '已是最新时 pending 应为空');
  assert(versionsApi.getState().installed?.version === '0.0.168', 'installed 应由 latest.json 准确填充');

  // 按需查看更新日志时才拉取一次 versions.json，二次调用命中缓存不再重复拉取
  await versionsApi.loadHistory?.();
  await versionsApi.loadHistory?.();
  assert(versionsHits === 1, `按需加载日志应只拉取 1 次 versions.json（实际 ${versionsHits}）`);
  assert(versionsApi.getState().history.length === 2, '加载后应展示完整历史版本');

  // 有新版本时：refresh 发现 id 变更后自动拉取 versions.json 并产生 pending
  acked = 'v0.0.167-prev';
  await versionsApi.refresh();
  assert(versionsApi.getState().pending.length === 1, '检测到新 id 后应产生 pending 更新');
  versionsApi.dispose();

  // 首次访问新设备（ackedId === null）：静默记录基线版本，不弹误导更新框且不拉取 105KB versions.json
  let freshLatestHits = 0;
  let freshVersionsHits = 0;
  let freshAcked: string | null = null;
  const freshVersions = createAppVersions({
    autoStart: false,
    fetchFn: (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('latest.json')) {
        freshLatestHits += 1;
        return new Response(
          JSON.stringify({ id: 'v0.0.168-opt', version: '0.0.168', date: '2026-12-26' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      freshVersionsHits += 1;
      return new Response('[]', { status: 200 });
    }) as typeof fetch,
    readAckedFn: () => freshAcked,
    writeAckedFn: (id) => {
      freshAcked = id;
    },
    isPageVisible: () => true,
  });
  await freshVersions.refresh();
  assert(
    freshLatestHits === 1 &&
      freshVersionsHits === 0 &&
      freshAcked === 'v0.0.168-opt' &&
      freshVersions.getState().pending.length === 0,
    '首次访问应静默记录基线版本，不弹更新框且零拉取 versions.json',
  );
  freshVersions.dispose();
  visible = false;
  assert(!visible, 'visibility 辅助变量检查');
}

export function verifyEngineeringUpgrades(): void {
  // 2. P0-3: 新手分阶段引导状态机
  const freshMeta = createMetaStore(memoryMetaStorage());
  const stage0 = computeOnboardingProfile(freshMeta.getState());
  assert(stage0.stage === 0, `新号应处于阶段 0（实际 ${stage0.stage}）`);
  assert(!stage0.showWaxInTopBar, '阶段 0 零余额时应隐藏顶栏火漆');
  assert(!stage0.showPlayGearRack && !stage0.showPlayMountCard, '阶段 0 应隐藏空战备与马厩侧板');
  assert(stage0.foldSecondaryModesByDefault, '阶段 0 应默认折叠次级玩法分组');
  assert(stage0.primaryCtaOverride === '开始首战', '阶段 0 主 CTA 应聚焦「开始首战」');

  freshMeta.recordMatch({
    matchId: 'onboard-m1',
    mode: 'arenaBrawl',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:2',
    hero: 'hook',
    kills: 2,
  });
  const stage1 = computeOnboardingProfile(freshMeta.getState());
  assert(stage1.stage === 1 && stage1.showPlayGearRack && stage1.showWaxInTopBar, '完成首战应晋升阶段 1 并开启战备架与火漆');

  for (let i = 2; i <= 3; i += 1) {
    freshMeta.recordMatch({
      matchId: `onboard-m${i}`,
      mode: 'arenaBrawl',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:2',
      hero: 'hook',
      kills: 2,
    });
  }
  const stage2 = computeOnboardingProfile(freshMeta.getState());
  assert(stage2.stage === 2 && stage2.showPlayMountCard && !stage2.foldSecondaryModesByDefault, '3 局后应晋升阶段 2 并展开马厩与全部玩法');

  freshMeta.gmUnlockAll();
  const stage3 = computeOnboardingProfile(freshMeta.getState());
  assert(stage3.stage === 3 && stage3.banner === null, '老手/满档应进入阶段 3 且移除新手提示条');

  // 3. P1-7: 防抖合并写入 + flush + schemaVersion 导出/导入
  assert(SAVE_DEBOUNCE_MS === 300, `存档防抖应为 300ms（实际 ${SAVE_DEBOUNCE_MS}）`);
  let backingWrites = 0;
  const backing = memoryMetaStorage();
  const countedBacking = {
    getItem: (k: string) => backing.getItem(k),
    setItem: (k: string, v: string) => {
      backingWrites += 1;
      backing.setItem(k, v);
    },
    removeItem: (k: string) => backing.removeItem(k),
  };
  const debounced = createDebouncedMetaStorage(countedBacking, { debounceMs: 300, bindLifecycle: false });
  debounced.setItem(META_SAVE_KEY, '{"v":1}');
  debounced.setItem(META_SAVE_KEY, '{"v":2}');
  debounced.setItem(META_SAVE_KEY, '{"v":3}');
  assert(backingWrites === 0, `防抖窗口内不应立即刷盘（实际写入 ${backingWrites} 次）`);
  assert(debounced.getItem(META_SAVE_KEY) === '{"v":3}', '防抖层应保证读己所写一致性');
  assert(debounced.hasPendingWrite(), '应标记待刷盘');
  assert(debounced.flush(), '手动 flush 应成功');
  assert(backingWrites === 1, `3 次连续写入经防抖合并后 flush 应仅写底层 1 次（实际 ${backingWrites}）`);
  assert(!debounced.hasPendingWrite(), 'flush 后不应残留待写状态');
  debounced.dispose();

  // Export / Import 校验
  const srcStore = createMetaStore(memoryMetaStorage());
  srcStore.gmAdjustTrophies(420);
  srcStore.gmAdjustGold(777);
  const exported = srcStore.exportSaveJson();
  const parsedEnv = JSON.parse(exported) as { format: string; schemaVersion: number };
  assert(parsedEnv.format === SAVE_EXPORT_FORMAT, '导出 JSON 应带规范 format 标识');
  assert(parsedEnv.schemaVersion === META_SAVE_VERSION, '导出 JSON 应带当前 schemaVersion');

  const dstStore = createMetaStore(memoryMetaStorage());
  const badJson = dstStore.importSaveJson('{broken json');
  assert(!badJson.ok, '损坏 JSON 应被拒绝');
  const futureVer = dstStore.importSaveJson(
    JSON.stringify({ format: SAVE_EXPORT_FORMAT, schemaVersion: META_SAVE_VERSION + 9, state: {} }),
  );
  assert(!futureVer.ok, '高于当前版本的未来存档应被安全拒绝');
  assert(dstStore.getState().trophies === 0, '失败导入不得污染现有存档');

  const okImport = dstStore.importSaveJson(exported);
  assert(okImport.ok, `合法存档导入应成功：${okImport.message}`);
  assert(
    dstStore.getState().trophies === 420 && dstStore.getState().gold === 777,
    `导入后杯数与金币应精确恢复（actual trophies=${dstStore.getState().trophies}, gold=${dstStore.getState().gold}）`,
  );

  // 4. P1-5: 可设种子确定性 RNG + 同种子对局可复现 + 60Hz 固定步长
  const r1 = createSeededRng(20261226);
  const r2 = createSeededRng(20261226);
  const r3 = createSeededRng(deriveSubSeed(20261226, 'bot-2'));
  for (let i = 0; i < 20; i += 1) {
    const a = r1();
    const b = r2();
    assert(a === b && a >= 0 && a < 1, '相同种子 PRNG 应产出完全一致的 [0,1) 序列');
  }
  assert(r1() !== r3(), '派生子种子应产出不同随机流');

  const runSeededSim = (seed: number): string => {
    setDefaultRngSeed(seed);
    try {
      const rosterRng = createSeededRng(deriveSubSeed(seed, 'roster'));
      const balls = createRosterForMode('arenaBrawl', { player: 'hook' }, rosterRng);
      const session = createMatchSession(balls, { mode: 'arenaBrawl', seed });
      const bots = balls.map((ball, idx) => ({
        ball,
        ai: createSimpleBot(ball, { seed: deriveSubSeed(seed, `bot-${idx}`) }),
      }));
      for (let stepIdx = 0; stepIdx < 120; stepIdx += 1) {
        const snap = session.snapshot();
        const skillHits = [];
        for (const { ai } of bots) {
          skillHits.push(
            ...ai.tick(FIXED_SIM_DT, balls, snap.phase, snap.openingChargeRemain, false, {
              brawlOrbs: snap.arenaBrawl?.orbs,
              brawlPits: snap.arenaBrawl?.pits,
            }),
          );
        }
        const phys = stepPhysics(balls, FIXED_SIM_DT, {});
        for (const { ball, ai } of bots) {
          skillHits.push(...ai.afterPhysics(FIXED_SIM_DT, balls, phys.wallHitIds.includes(ball.id)));
        }
        session.tick(
          FIXED_SIM_DT,
          [...phys.hits, ...skillHits],
          phys.bellRamIds,
          phys.wallHitIds,
          phys.contactPairs,
        );
      }
      const endSnap = session.snapshot();
      return JSON.stringify({
        red: endSnap.redScore,
        blue: endSnap.blueScore,
        balls: balls.map((b) => [b.hero, Math.round(b.x * 1e4), Math.round(b.y * 1e4), Math.round(b.hp * 10)]),
      });
    } finally {
      setDefaultRngSeed(null);
    }
  };
  const simA = runSeededSim(987654);
  const simB = runSeededSim(987654);
  assert(simA === simB, `相同种子两场 120 步对战模拟结果应逐位一致！A=${simA} B=${simB}`);

  // 固定步长累加器：60Hz vs 120Hz 总步数严格一致，顿帧不步进，卡顿封顶不雪崩
  const clock60 = createFixedTimestep();
  let steps60 = 0;
  for (let i = 0; i < 60; i += 1) {
    clock60.advance(1 / 60, (dt) => {
      assert(Math.abs(dt - FIXED_SIM_DT) < 1e-9, '固定步长 dt 必须恒等于 1/60');
      steps60 += 1;
    });
  }
  const clock120 = createFixedTimestep();
  let steps120 = 0;
  for (let i = 0; i < 120; i += 1) {
    clock120.advance(1 / 120, () => {
      steps120 += 1;
    });
  }
  assert(steps60 === 60 && steps120 === 60, `60Hz 与 120Hz 跑满 1 秒均应推进 60 步（60Hz=${steps60}, 120Hz=${steps120}）`);

  const hitstopAdv = clock60.advance(0, () => {
    throw new Error('顿帧 dt=0 不应触发物理子步');
  });
  assert(hitstopAdv.steps === 0, '顿帧应返回 0 步');

  let spikeSteps = 0;
  const spikeAdv = clock60.advance(0.5, () => {
    spikeSteps += 1;
  });
  assert(
    spikeSteps <= MAX_FIXED_SUBSTEPS && spikeAdv.steps === spikeSteps,
    `卡顿大帧应限制最大追帧子步数 <= ${MAX_FIXED_SUBSTEPS}（实际 ${spikeSteps}）`,
  );

  // 5. P2-2: PWA Service Worker 路由策略与注册资格纯函数校验
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/latest.json') === 'network-only',
    'latest.json 必须严格 network-only 以防版本轮询命中旧缓存',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/versions.json') === 'network-only',
    'versions.json 必须严格 network-only',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/sw.js') === 'network-only',
    'sw.js 自身必须严格 network-only',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/?verify=1', 'navigate') === 'network-only',
    '带 ?verify=1 巡检请求必须绕过 SW 缓存',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/?_reload=123', 'navigate') === 'network-only',
    '带 ?_reload= 强刷请求必须绕过 SW 缓存',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/', 'navigate') === 'network-first',
    '主页面导航必须走 network-first（离线可回退缓存壳页）',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/assets/game-core-AbCd1234.js') === 'cache-first',
    '带 Vite 内容哈希的 JS 资源必须走 cache-first 0ms 秒开',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/assets/index-ZzYy9876.css') === 'cache-first',
    '带 Vite 内容哈希的 CSS 资源必须走 cache-first',
  );
  assert(
    resolveSwCacheStrategy('https://example.com/idea9_pinball/art/hero_hook.webp') === 'stale-while-revalidate',
    '美术图片贴图应走 stale-while-revalidate',
  );
  assert(
    !isSwRegistrationEligible({
      isDev: false,
      search: '?verify=1',
      protocol: 'https:',
      hostname: 'sung1011.github.io',
      hasServiceWorker: true,
    }),
    '?verify=1 场景禁止注册 SW',
  );
  assert(
    !isSwRegistrationEligible({
      isDev: true,
      search: '',
      protocol: 'http:',
      hostname: 'localhost',
      hasServiceWorker: true,
    }),
    'DEV 模式默认禁止注册 SW（除非显式带 ?sw=1）',
  );
  assert(
    isSwRegistrationEligible({
      isDev: false,
      search: '',
      protocol: 'https:',
      hostname: 'sung1011.github.io',
      hasServiceWorker: true,
    }),
    '生产 HTTPS 环境应允许注册 SW',
  );
  assert(
    isSwRegistrationEligible({
      isDev: false,
      search: '',
      protocol: 'http:',
      hostname: 'localhost',
      hasServiceWorker: true,
    }),
    '生产预览 localhost 环境应允许注册 SW',
  );

  // 6. P2-1: 蒙特卡洛英雄平衡性模拟器确定性与对称场次校验
  const simOpt = {
    mode: 'duel' as const,
    branch: 'none' as const,
    heroes: ['hook', 'ring'] as const,
    matchesPerPair: 1,
    maxMatchSec: 18,
    seed: 20261226,
  };
  const balA = runHeroBalanceSimulation(simOpt);
  const balB = runHeroBalanceSimulation(simOpt);
  assert(balA.totalMatches === 2, `2 骑士 1v1 镜像对决应恰好跑 2 场（实际 ${balA.totalMatches}）`);
  assert(
    balA.heroes.length === 2 &&
      balA.heroes[0]!.matches === 2 &&
      balA.heroes[1]!.matches === 2,
    '1v1 镜像对决每位骑士场次必须严格相等',
  );
  assert(
    JSON.stringify(balA.heroes) === JSON.stringify(balB.heroes),
    '同种子两次平衡性仿真统计必须逐位一致',
  );
  const balTxt = formatBalanceReport(balA);
  assert(
    balTxt.includes('钩刺') && balTxt.includes('磁环') && balTxt.includes('胜率标准差'),
    '平衡性报表应完整输出骑士中文名与胜率标准差摘要',
  );
}
