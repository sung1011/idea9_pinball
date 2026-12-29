export type ChangeLogItem = {
  title: string;
};

export type AppVersionEntry = {
  id: string;
  version: string;
  date: string;
  summary: string;
  /** 面向玩家的 1~3 条带图标简明要点；有值时优先展示，完整 summary 收纳在详情折叠区 */
  highlights?: readonly string[];
};

export type VersionGroup = {
  version: string;
  date: string;
  summaries: string[];
  /** 可选完整更新说明，供设置页「详情」折叠展开 */
  details?: string[];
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
  { title: '✦ 圣徽独立为「王庭圣印星盘」：6 孔六芒星盘空间嵌纹 + 5 款永久圣徽核，零随机洗词条零火漆消耗' },
  { title: '⬆️ 皇家马厩明确「升阶 / 杂交」操作：点选坐骑仅查看详情，彻底杜绝点错误吃坐骑' },
  { title: '🌿 皇家马厩大幅降噪：文字量锐减逾半，以图标与彩色数值胶囊替代长段说明，一眼扫清属性与操作' },
  { title: '🏇 主大厅减负收口：移除立绘左侧独立「皇家马厩」挂牌，左侧草场视野更通透聚焦骑士立绘' },
  { title: '🛡️ 自动化回归防线升级：新增 6 组 Wave 4 核心机制与模块化单测（总计 32/32 全绿）' },
  { title: '🏗️ 赛局引擎无环解耦：matchSession.ts 瘦身 34%（3359→2202 行），抽离 3 大核心子模块' },
  { title: '🧩 AI 引擎无环模块化拆解：simpleBot.ts 瘦身 79%（1758→369 行），拆分为 4 个内聚子模块' },
  { title: '📱 双端触控热区升级：放大顶栏、玩法抽屉关闭钮/卡片与设置开关，误触率大幅降低' },
  { title: '⚖️ 平衡性深度收口：修复震锤近身 AI 侧偏空技，1v1 极差骤降 29.2% 至 37.5%' },
  { title: '⚖️ 平衡性三轮收敛：修复井绳蛛网叠伤 Bug，强化磁环磁盾与钩刺破阵协同' },
  { title: '⚖️ 平衡性二轮收敛：修复磁环贴壁弹射与闪弧刺背/虚影破影斩 AI 缺陷' },
  { title: '⚖️ 平衡性首轮收敛：修复钩刺 AI 漏放连刺与折星 AI 瞄墙缺陷，胜率大幅回正' },
  { title: '📊 新增 10 骑士蒙特卡洛平衡性压测（支持 1v1/2v2 与流派分支，确定性可复现）' },
  { title: '⚔️ 枪锋专属「百炼枪坊」：实战自动涨熟练度，Lv.2 解锁 4 选 1 战术铭刻' },
  { title: '⚡ 工程与新手体验升级：轻量版本检测、新手分阶段引导与 JSON 存档备份上线' },
  { title: '🐎 马具并入皇家马厩：每骑士专属契约坐骑 + 御厩共鸣全营地保底' },
  { title: '🎥 战斗升级 2.5D 立体沙盘斜视角（局内按 V 可一键切回经典俯视）' },
  { title: '✨ 全战场轻 2.5D 光影纵深、跃空伪 Z 高度与立体立柱升级' },
  { title: '⚔️ 全员普攻/流派差异化重构、多场景动态 BGM 与移动端滚动修复' },
  { title: '🏡 「皇家马厩」上线：4×4 坐骑二合一合成、6 大跨系异变神兽与换乘外观' },
  { title: '🌟 第 10 位骑士「折星」专属英雄战役第十章【星穹折镜】上线' },
  { title: '🎯 全 9 骑士技能纯化与台球几何折射新骑士「折星」登场' },
  { title: '🎪 「铁蹄狂飙 / 挑金环 / 弹珠台」归入娱乐玩法，互坑不扣荣耀杯' },
  { title: '🔥 新增 8 人热山芋玩法「炙弹传劫」与 4 型坐骑底盘 + 3+1 技能架构' },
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
  if (
    typeof entry.id !== 'string' ||
    entry.id.length === 0 ||
    typeof entry.version !== 'string' ||
    typeof entry.date !== 'string' ||
    typeof entry.summary !== 'string'
  ) {
    return false;
  }
  if (
    entry.highlights !== undefined &&
    (!Array.isArray(entry.highlights) ||
      entry.highlights.some((h) => typeof h !== 'string' || h.trim().length === 0))
  ) {
    return false;
  }
  return true;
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

const LEADING_ICON_RE = /^[\p{Extended_Pictographic}\u2600-\u27BF]/u;

function inferChangelogIcon(text: string): string {
  if (/马厩|坐骑|马具|神驹|战马/.test(text)) return '🐎';
  if (/2\.5D|视角|读条|美术|立绘|特效|光影/.test(text)) return '🎨';
  if (/战役|关卡|章节|大地图|吃鸡|狂飙|弹珠|金环|热山芋|玩法/.test(text)) return '🗺️';
  if (/战具|枪锋|圣徽|铁匠|铭刻|共鸣|宝箱|悬赏/.test(text)) return '⚔️';
  if (/性能|分包|轮询|工程|存档|修复|门禁/.test(text)) return '⚡';
  return '📜';
}

/** 将原始更新条目精炼为面向玩家的 1~3 条简明要点（短句原样保留，长工程说明自动提炼）。 */
export function summarizeForPlayer(entry: AppVersionEntry): string[] {
  if (entry.highlights && entry.highlights.length > 0) {
    return entry.highlights.map((h) => h.trim()).filter(Boolean);
  }
  const raw = entry.summary.trim();
  if (raw.length <= 56) {
    return [raw];
  }
  const head = raw.split(/[：:。；\n]/)[0]?.trim() || raw;
  const cleaned = head
    .replace(/^「([^」]+)」$/, '$1')
    .replace(/（[^）]{16,}）/g, '')
    .trim();
  const capped = cleaned.length > 52 ? `${cleaned.slice(0, 51)}…` : cleaned;
  const line = LEADING_ICON_RE.test(capped) ? capped : `${inferChangelogIcon(raw)} ${capped}`;
  return [line];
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
    const playerLines = summarizeForPlayer(entry);
    group.summaries.push(...playerLines);
    const hasExtraDetail =
      Boolean(entry.highlights && entry.highlights.length > 0 && entry.summary.trim().length > 0) ||
      entry.summary.trim().length > 56;
    if (hasExtraDetail) {
      if (!group.details) {
        group.details = [];
      }
      group.details.push(entry.summary.trim());
    }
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
