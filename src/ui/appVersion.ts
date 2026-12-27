export type ChangeLogItem = {
  title: string;
};

export type AppVersionEntry = {
  id: string;
  version: string;
  date: string;
  summary: string;
};

export type VersionGroup = {
  version: string;
  date: string;
  summaries: string[];
  ids: string[];
};

export type VersionState = {
  entries: AppVersionEntry[];
  grouped: VersionGroup[];
  history: VersionGroup[];
  installed: VersionGroup | null;
  pending: VersionGroup[];
  flash: string;
};

export type LatestVersionPointer = {
  id: string;
  version: string;
  date: string;
};

export type AppVersions = {
  getState: () => VersionState;
  subscribe: (listener: () => void) => () => void;
  refresh: () => Promise<void>;
  loadHistory?: () => Promise<void>;
  checkUpdate: () => Promise<void>;
  applyUpdate: () => Promise<void>;
  dispose: () => void;
};

export const APP_VERSION = {
  version: __APP_VERSION__,
  sha: __GIT_SHA__,
};

export const CHANGE_LOG: readonly ChangeLogItem[] = [
  { title: '全面完成 P0 + P1 八项核心工程与体验优化（轮询流量瘦身 99.98%、自动化 CI 门禁、新手分阶段降噪、超大文件拆分、确定性 RNG + 60Hz 固定步长、Node 单测、存档防抖与备份、按需分包减重 32%）：1) 版本轮询改为 60s 后台暂停检查 <100B 的 latest.json，首访静默记录基线不弹误导窗，仅检测到更新或打开版本页时按需拉取完整 versions.json；2) 搭建脱离浏览器的 Node 纯逻辑自检（npm test，31 项 4s 跑完）与跨平台无头 Chrome ?verify=1 自动化门禁（npm run verify:browser），全面接入 GitHub Actions 发布流水线；3) 实装 4 阶段新手渐进披露（Stage 0 首战聚焦单主按钮「开始首战」、隐藏零余额火漆与空战备侧板、玩法抽屉默认折叠次级分组并支持一键展开，随进度自动切换老手完整视图）；4) 存档升级 300ms 防抖合并写入 + visibilitychange/pagehide/beforeunload 离页刷盘，并在设置常规页上线 schemaVersion 校验的 JSON 存档导出/导入备份；5) 按领域拆分 metaSave.ts（4957→1789 行，拆出 src/core/meta/* 7 模块）、matchSession.ts（拆出 src/core/match/*）与 main.ts（抽离 ModeViewRegistry 统一调度 7 套玩法视图）；6) 核心层 43+ 处 Math.random 全部统一至可设种子 Mulberry32 PRNG（支持同种子对局逐位复现），战斗主循环接入 60Hz 固定步长累加器与零丢帧边缘输入缓冲；7) 大厅 6 个二级页签、poloView 与 bombTagView 全量动态分包，精简离线日志，主入口 index.js 由 429 KB 降至 291 KB（-32%），零循环分包警告' },
  { title: '「马具全面升级并入皇家马厩合成培养（方案 B：三柱战备分化第一步 + 每英雄专属离格坐骑契约 + 御厩共鸣保底）」：1) 马具四大物理手感完整融入皇家马厩四大坐骑血统——赤焰烈鬃承袭「急刹响马刺」（急刹蓄弹 + 回正爆发冲势）、玄铁重蹄承袭「重甲镇岳鞍」（抗击退 + 硬控/沉默减免）、苍岚疾羽承袭「游牧轻骑鞍」（压弯转向 + 巡航保底）、星霜辉角承袭「弹射金蹄铁」（弹墙提速 + 强拧窗延长），六大跨系异变神兽双亲各继承 60% 物理手感，全程恪守 T5===T6 封顶与低段位公平折算；2) 退役铁匠铺旧马具掉落池（铁匠铺专注「枪锋 + 圣徽」双槽锻造、AI 战具同步缩减为双槽杜绝双叠加），对旧存档马具及旧共用坐骑实行无损补偿迁移（按品质足额折算金币/燕麦/良驹徽印/灵犀草，旧穿戴精钢/鎏金/传奇马具直赠对应血统 T2/T3/T4 专属契约战驹并弹出一次性通知）；3) 升级为每位骑士独立专属坐骑契约（离格出栏存储在 4×4 繁育棋盘之外，彻底杜绝 16 格卡盘并保留离格放牧产金），支持牧场坐骑一键原地融合/杂交升阶骑士主骑、局内默认保留英雄本命战兽剪影并可随时切换「幻化异兽形态」；4) 实装「御厩共鸣」全营地保底（单主 T2/T3/T5 开启 T1/T2/T3 保底、双主 T5 达 T4 94% 封顶战力，彻底消除换英雄惩罚），同步提速养成节奏（每日 2 次免费召驹、燕麦召驹降至 2 草、金币召驹降至 90 金、战后燕麦与幼驹掉率上调）；5) 主大厅战备架统一为「枪锋 / 坐骑·马具 / 圣徽」三柱入口，铁匠铺与皇家马厩互链直达，补齐全链路自检与旧档迁移单测' },
  { title: '战斗正式升级为「方案 B · Pixi 2.5D 立体沙盘斜视角」（类似 pinball_godot 锦标赛弹珠台观感，默认开启并完美融合 v0.0.165 轻 2.5D 光影与伪 Z 高度，支持局内随时一键切换回经典俯视）：1) 实装精确 3D 针孔投影/解析逆投影引擎与双通道外扩 PerspectiveMesh 合成管线（经典 24.5° / 大地图 22° 黄金倾角，四角零裁切适配 16:9 / 16:10 / 956×440 手机矮横屏），大厅保持平展、开战 0.42s 平滑俯倾入场；2) 实装多主题 18 阶平滑天空远景与城堡望楼背景（晴日蓝天/火山暮色/星穹深靛），以及贴合圆角半径的 3D 挤出北侧石木护墙、飘扬红蓝战旗、南侧青铜铆钉木台厚切面，与圣坛矮柱/摆动青铜古钟、八杀折返桩、大地图石柱、马球立体球门、破阵火盆、弹珠缓冲墩、吃鸡补给箱全量 Y-Sort 穿插遮挡；3) 零损复用全部 119 张俯视分层贴图升级「骑士 7 层骨架 Z 轴立体错位」+ 脚底接触影/阵营碰撞基环 + 腾空抛物线与 visualZ 联动离地弧线，伤害飘字与头顶血条/本人金标独立正交锐利渲染；4) 接入精确 2.5D 地面逆射线鼠标瞄准、大地图小地图梯形视锥白框、局内顶右「2.5D / 俯视」快捷钮、PC 端 V 键秒切与设置常规页持久化视角开关，并补齐 verifyBattle25d 全链路自检' },
  { title: '全面落地「轻 2.5D（2D+ 立体质感）」视觉纵深升级（100% 保持 1:1 平面碰撞与台球折射精度、零外置大图增重）：1) 新建统一全局斜上左光源与世界级地面斜投影系统（depth25dView），全战场骑士/坐骑/长枪/战役光塔与首领统一向右下方投射双层柔和影并随跃空高度平滑分离淡化；2) 实装纯表现伪 Z 轴高度系统（震锤踏岳抛物线高跃、闪弧虚影轻浮、高速冲锋步态起伏、皇家马球重枪抽射弹跳与受击震浮）与实时 Y-Sorting 纵深排序，消除前后骑手遮挡穿帮；3) 全 23 个战场升级 2.5D 内壁立体厚度与北/西墙斜影、圆柱/椭圆立柱与大地图石墩 2.5D 立体柱身、破阵擂台 4 座深陷玄武岩熔坑内峭壁与岩浆反光；4) 接入分主题前景轻视差（晴日云影尘光 / 星穹紫金星尘 / 熔岩火星余烬，1.09× 镜头视差）并与居中微推打击镜头无缝协同' },
  { title: '全员去同质化重构、多场景动态配乐与打击感升级、必杀演出战痕及移动端手感与滚动修复：1) 英雄差异化 4 项重构——折星普攻改星光折镖反弹、风镰改 ±72° 侧翼宽弧镰、镜卫高账圣光刃；镜卫 4B 重塑为圣盾光幕墙、钉壳与震锤分化静锚/动撞定位、全 10 骑士 B 流派去模板化并补齐 5 型 AI 走位性格；2) 音画情绪与打击反馈升级——新增 6 种离线烘焙 PCM 采样与 5 套自适应多场景 BGM（大厅/常规/铁蹄狂飙末圈升调/街机/吃鸡），接入 5 档分层卡肉、160ms 击杀慢放、居中镜头缩放冲击与边缘受击/残血/必杀全屏光效；3) 演出与触控手感打磨——新增全 10 骑士无遮挡必杀横幅演出、44 槽上限持久化地面战痕、移动端软磁吸预瞄锁定及浮动摇杆动态跟手追随；4) 修复移动端全局 touchmove 阻断与根级 touch-action 导致的骑士名册、皇家马厩、荣耀大道、设置、战报等弹窗列表无法滚动与下拉框无法展开问题' },
  { title: '完整上线「皇家马厩」坐骑合成培养系统与真·战场换乘外观进化体系：1) 实装 4×4 阳光草场围栏二合一合成棋盘（支持拖拽与双点快合、金/紫可合伙伴高亮、一键快合 T1、上锁防误合、离线放牧自动产金与草料、皇家马驿放归徽印与定向兑换及百骏图鉴领奖）；2) 打造 4 大基础血统（赤焰烈鬃/玄铁重蹄/苍岚疾羽/星霜辉角）× T1~T6 进化阶梯与 6 大隐藏跨血统杂交异变神兽（炽羽天鹫/熔炉战犀/冰焰独角兽/罡风暗豹/曜冰铁犀/极光圣鹫，含星霜灵犀草催化与 3/3 必出保底）+ 8 类性格基因（T4+ 双亲双基因遗传）；3) 实装真·战场独立坐骑换乘与 T1~T6 视觉进化（独立 6 层坐骑物种切换、银铁/鎏金额甲、颈脊流光、T5 皇家金冠、T6/异变双色能量光翼、血脉蹄尘、满速色带与 10 套血脉特技地面特效）；4) 并行接入段位宝箱、皇冠宝箱、每日悬赏与战后结算产出，内置 T5===T6 战力封顶、低段缩比护栏、透明 AI 伴骑配装与大厅对称入口卡' },
  { title: '上线第 10 位骑士「折星」专属英雄战役第十章【星穹折镜】：1) 定制 84×46 深靛紫晶星穹观象台战场、四柱几何折光导引线、星盘雷达与专属紫晶光塔/锁舵星轨铁骑/流光鹿/星穹裁决者战场特效，并扩展【1·折角飞梭】支持大地图四座星穹石柱镜面反射；2) 围绕折星台球几何机制设计三幕专属关卡——第一幕借边墙/石柱/【3·弹力斜板】折射【1·折角飞梭】击碎 3 座星棱光塔，第二幕以【2·锁舵镖】锁死 3 骑星轨铁骑直撞边墙与斜板破甲并触发紧急军令追猎【星穹流光鹿】（满能量+削弱首领），第三幕以斜板与锁舵反震破防、开启【4·星轨狂飙】连弹斩落终章首领【星穹裁决者·阿斯特拉】；3) 接通十章逐章解锁闭环——通关第九章开启第十章，通关第十章免费永久解锁折星（骑士名册同步保留 160 金币招募捷径并新增「前往第十章 →」直达入口）' },
  { title: '全9骑士基础技纯化与A/B流派补救重构，井绳必杀重做为多线「天罗蛛网」，新增战具「余韵返冷章」与第10位台球几何折射骑士「折星」（折角飞梭/锁舵镖/弹力斜板/弹壁蓄锋/星轨狂飙）' },
  { title: '按方案 A 将「铁蹄狂飙」「疾驰挑金环」「圣殿弹珠台」统一归为「娱乐玩法」（趣味互坑 · 不扣荣耀杯 · 照常领奖励），八骑乱斗收敛为 4 模式 2×2；解耦技能联动钩子与零伤锁，疾驰挑金环开放 4 骑伤血互坑（3s 快返场 + 断连掠分 +150）、圣殿弹珠台升级为 4 骑同台抢钟乱斗（3s 快返场 + 撞飞掠分 +400 与 FEVER 充能 + 专属弹珠 AI），短硬控上限 0.55s 并恢复血条与战后数据统计表。' },
  { title: '新增 PvP 玩法「炙弹传劫 · 热山芋狂飙」（8 骑同屏高压甩锅淘汰）：≥6 人同燃双火焰王冠、持弹 +26% 移速与 +32% 压弯转向、碰撞/技能命中即刻传弹并享 1.15s 免疫与弹性弹开、≤2s 惊险甩锅保底续命至 2.2s 并获额外必杀充能；普攻不致死仅火冠归零引爆淘汰并随淘汰缩圈灼烧，默认开放且配专属玄武岩角斗场、火冠引信动效与热山芋 AI（前 3 获胜）。' },
  { title: '全面落地「四型坐骑底盘物理分型 + 九骑士 3 主动 / 1 必杀 / 1 常驻被动 + 36 双流派无损承接」核心机制升级：1) 实装重装战犀（钉壳/震锤：355 血·1.35 质量·1.08 体型·7.4 极速·厚重抗退）、疾速轻骑（闪弧/风镰：260 血·0.78 质量·0.94 体型·8.7 极速·1.35× 锐利压弯与 1.15s 快刺）、均衡枪骑（钩刺/井绳：300 血·1.0 质量·8.0 极速）与异能控场（磁环/链生/镜卫：285 血·0.92 质量·7.9 极速）四套差异化物理底盘，并接入非对称质量球球弹撞、转向角速度、枪尖冷却/拼枪压制与职业普攻特质（磁环斥推、链生疗友、镜卫蓄账、闪弧侧背刺、风镰叠风势、钩刺拼枪返钩矛冷却）；2) 九位骑士全部升级为「3 枚主动技（键位 1–3）+ 1 枚必杀技（键位 4 / Space）+ 1 枚 0 按键常驻被动（独立被动徽章 P）」，完整保留并无损承接全部 36 槽 / 72 条双流派荣耀强化与战斗特效；3) 重构战斗右下角扇形轮盘为 3 枚大口径主动键（68px 宽间距防误触）+ 中心必杀键 + 右上常驻被动状态徽章（含内冷擦除、激活金光、层数/账本角标与长按详述），并同步升级大厅技能槽（P/1/2/3/4）、骑士名册底盘三维条与被动页签、新手引导第 4/5 关及全部 9 章英雄战役按键提示' },
];

export const ACKED_VERSION_KEY = 'idea9PinballAckedVersion';
export const HISTORY_LIMIT = 10;
export const POLL_MS = 60_000;

const RELOAD_PARAM = '_reload';
const FLASH_MS = 2000;

export function isAppVersionEntry(value: unknown): value is AppVersionEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.version === 'string' &&
    typeof entry.date === 'string' &&
    typeof entry.summary === 'string'
  );
}

export function isLatestVersionPointer(value: unknown): value is LatestVersionPointer {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.version === 'string' &&
    entry.version.length > 0 &&
    typeof entry.date === 'string'
  );
}

export function parseLatestVersion(data: unknown): LatestVersionPointer | null {
  return isLatestVersionPointer(data) ? data : null;
}

export function parseVersions(data: unknown): AppVersionEntry[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter(isAppVersionEntry);
}

/** 按 `version` 分组，保持文件顺序（新→旧）。 */
export function groupVersions(entries: AppVersionEntry[]): VersionGroup[] {
  const groups: VersionGroup[] = [];
  const byVersion = new Map<string, VersionGroup>();
  for (const entry of entries) {
    let group = byVersion.get(entry.version);
    if (!group) {
      group = { version: entry.version, date: entry.date, summaries: [], ids: [] };
      byVersion.set(entry.version, group);
      groups.push(group);
    }
    group.summaries.push(entry.summary);
    group.ids.push(entry.id);
    if (entry.date > group.date) {
      group.date = entry.date;
    }
  }
  return groups;
}

export function findGroupIndex(groups: VersionGroup[], acked: string | null): number {
  if (!acked) {
    return -1;
  }
  return groups.findIndex((group) => group.ids.includes(acked) || group.version === acked);
}

function baseUrlPrefix(): string {
  return (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
}

function latestUrl(): string {
  return `${baseUrlPrefix()}latest.json?t=${Date.now()}`;
}

function versionsUrl(): string {
  return `${baseUrlPrefix()}versions.json?t=${Date.now()}`;
}

function readAcked(): string | null {
  try {
    return localStorage.getItem(ACKED_VERSION_KEY);
  } catch {
    return null;
  }
}

function writeAcked(id: string): void {
  try {
    localStorage.setItem(ACKED_VERSION_KEY, id);
  } catch {
    // ignore quota / private mode
  }
}

function stripReloadParam(): void {
  if (typeof window === 'undefined' || typeof history === 'undefined') {
    return;
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has(RELOAD_PARAM)) {
    return;
  }
  url.searchParams.delete(RELOAD_PARAM);
  history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export function hardReload(): void {
  const url = new URL(window.location.href);
  url.searchParams.set(RELOAD_PARAM, String(Date.now()));
  window.location.replace(url.toString());
}

export type CreateAppVersionsOpts = {
  pollMs?: number;
  fetchFn?: typeof fetch;
  readAckedFn?: () => string | null;
  writeAckedFn?: (id: string) => void;
  isPageVisible?: () => boolean;
  autoStart?: boolean;
};

export function createAppVersions(opts: CreateAppVersionsOpts = {}): AppVersions {
  const pollMs = Math.max(1000, opts.pollMs ?? POLL_MS);
  const fetchFn = opts.fetchFn ?? ((input, init) => fetch(input, init));
  const getAcked = opts.readAckedFn ?? readAcked;
  const setAcked = opts.writeAckedFn ?? writeAcked;
  const isVisible =
    opts.isPageVisible ??
    (() => typeof document === 'undefined' || document.visibilityState === 'visible');

  let entries: AppVersionEntry[] = [];
  let latestPointer: LatestVersionPointer | null = null;
  let loadedVersionsForId: string | null = null;
  let ackedId: string | null = getAcked();
  let flash = '';
  let flashTimer = 0;
  let timer = 0;
  let lastPollAt = 0;
  let inFlightPoll: Promise<void> | null = null;
  let inFlightHistory: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const snapshot = (): VersionState => {
    const grouped = groupVersions(entries);
    if (grouped.length === 0 && latestPointer) {
      const ptrGroup: VersionGroup = {
        version: latestPointer.version,
        date: latestPointer.date,
        summaries: [],
        ids: [latestPointer.id],
      };
      const isUpToDate = ackedId === latestPointer.id || ackedId === latestPointer.version;
      return {
        entries,
        grouped: isUpToDate ? [ptrGroup] : [],
        history: [],
        installed: ptrGroup,
        pending: isUpToDate ? [] : [ptrGroup],
        flash,
      };
    }
    const idx = findGroupIndex(grouped, ackedId);
    const installed = idx === -1 ? (grouped[0] ?? null) : grouped[idx];
    const pending = !ackedId
      ? grouped[0]
        ? [grouped[0]]
        : []
      : idx === -1
        ? grouped
        : grouped.slice(0, idx);
    return {
      entries,
      grouped,
      history: grouped.slice(0, HISTORY_LIMIT),
      installed,
      pending,
      flash,
    };
  };

  const showFlash = (message: string): void => {
    flash = message;
    emit();
    if (flashTimer) {
      window.clearTimeout(flashTimer);
    }
    flashTimer = window.setTimeout(() => {
      flash = '';
      flashTimer = 0;
      emit();
    }, FLASH_MS);
  };

  const loadFullVersions = async (force = false): Promise<void> => {
    if (!force && entries.length > 0 && latestPointer && loadedVersionsForId === latestPointer.id) {
      return;
    }
    if (inFlightHistory) {
      return inFlightHistory;
    }
    inFlightHistory = (async () => {
      try {
        const response = await fetchFn(versionsUrl(), { cache: 'no-store' });
        if (!response.ok) {
          return;
        }
        const next = parseVersions(await response.json());
        if (!next.length) {
          return;
        }
        ackedId = getAcked();
        entries = next;
        latestPointer = {
          id: next[0].id,
          version: next[0].version,
          date: next[0].date,
        };
        loadedVersionsForId = next[0].id;
        emit();
      } catch {
        // ignore network errors; next poll retries
      } finally {
        inFlightHistory = null;
      }
    })();
    return inFlightHistory;
  };

  const pollLatest = async (optsPoll?: { force?: boolean; fallbackToFull?: boolean }): Promise<void> => {
    const force = optsPoll?.force ?? false;
    if (!force && !isVisible()) {
      return;
    }
    if (inFlightPoll) {
      return inFlightPoll;
    }
    inFlightPoll = (async () => {
      lastPollAt = Date.now();
      try {
        const response = await fetchFn(latestUrl(), { cache: 'no-store' });
        if (!response.ok) {
          if (optsPoll?.fallbackToFull) {
            await loadFullVersions(force);
          }
          return;
        }
        const pointer = parseLatestVersion(await response.json());
        if (!pointer) {
          if (optsPoll?.fallbackToFull) {
            await loadFullVersions(force);
          }
          return;
        }
        ackedId = getAcked();
        const pointerChanged = !latestPointer || latestPointer.id !== pointer.id;
        latestPointer = pointer;
        if (!ackedId) {
          // 首次访问的新设备已加载最新线上包：静默记录当前版本为基线，避免首屏弹出误导性「有新版本」挡住新手引导，也省去首次 105KB 拉取
          setAcked(pointer.id);
          ackedId = pointer.id;
          if (pointerChanged) {
            emit();
          }
          return;
        }
        const hasPending = ackedId !== pointer.id && ackedId !== pointer.version;
        if (hasPending) {
          if (loadedVersionsForId !== pointer.id || entries.length === 0) {
            await loadFullVersions(true);
            return;
          }
        }
        if (pointerChanged) {
          emit();
        }
      } catch {
        if (optsPoll?.fallbackToFull) {
          await loadFullVersions(force);
        }
      } finally {
        inFlightPoll = null;
      }
    })();
    return inFlightPoll;
  };

  const refresh = async (): Promise<void> => {
    await pollLatest({ force: true, fallbackToFull: true });
  };

  const loadHistory = async (): Promise<void> => {
    await loadFullVersions(false);
  };

  const clearCaches = async (reloadDelayMs = 0): Promise<void> => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // still reload so the shell refetches
    }
    if (reloadDelayMs > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, reloadDelayMs);
      });
    }
    hardReload();
  };

  const applyUpdate = async (): Promise<void> => {
    const newestId = entries[0]?.id ?? latestPointer?.id;
    if (newestId) {
      setAcked(newestId);
      ackedId = newestId;
      emit();
    }
    try {
      await clearCaches();
    } catch {
      hardReload();
    }
  };

  const checkUpdate = async (): Promise<void> => {
    await pollLatest({ force: true, fallbackToFull: true });
    if (entries.length === 0) {
      await loadFullVersions(true);
    }
    const state = snapshot();
    if (!state.entries.length && !latestPointer) {
      showFlash('暂时读不到版本说明');
      return;
    }
    if (state.pending.length) {
      showFlash('有新版本');
      return;
    }
    showFlash('已是最新');
  };

  const onVisibilityChange = (): void => {
    if (!isVisible()) {
      return;
    }
    if (Date.now() - lastPollAt >= pollMs) {
      void pollLatest({ force: false, fallbackToFull: false });
    }
  };

  if (opts.autoStart !== false) {
    stripReloadParam();
    void pollLatest({ force: false, fallbackToFull: true });
    if (typeof window !== 'undefined') {
      timer = window.setInterval(() => {
        if (isVisible()) {
          void pollLatest({ force: false, fallbackToFull: false });
        }
      }, pollMs);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
  }

  return {
    getState: snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    loadHistory,
    checkUpdate,
    applyUpdate,
    dispose: () => {
      if (timer) {
        window.clearInterval(timer);
        timer = 0;
      }
      if (flashTimer) {
        window.clearTimeout(flashTimer);
        flashTimer = 0;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      listeners.clear();
    },
  };
}
