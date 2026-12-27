import type { TechStorage } from '../techSave';

export const SAVE_DEBOUNCE_MS = 300;
export const SAVE_EXPORT_FORMAT = 'idea9_pinball_save_v1';

export type DebouncedMetaStorage = TechStorage & {
  removeItem?: (key: string) => void;
  flush: () => boolean;
  hasPendingWrite: () => boolean;
  dispose: () => void;
};

export type ExportedMetaSaveEnvelope<TState = unknown> = {
  format: typeof SAVE_EXPORT_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  state: TState;
};

export type ParsedMetaSaveImport =
  | {
      ok: true;
      rawState: Record<string, unknown>;
      schemaVersion: number;
    }
  | {
      ok: false;
      message: string;
    };

export function isDebouncedMetaStorage(
  storage: TechStorage | null | undefined,
): storage is DebouncedMetaStorage {
  return Boolean(storage && typeof (storage as DebouncedMetaStorage).flush === 'function');
}

/**
 * 为底层 localStorage 包装防抖合并写入（默认 300ms）与离页即时刷盘，
 * 避免高频状态变更每次同步 JSON.stringify + setItem 卡顿主线程，同时确保切后台/关闭页面不丢档。
 */
export function createDebouncedMetaStorage(
  backing: TechStorage & { removeItem?: (key: string) => void },
  opts?: { debounceMs?: number; bindLifecycle?: boolean },
): DebouncedMetaStorage {
  const debounceMs = Math.max(0, opts?.debounceMs ?? SAVE_DEBOUNCE_MS);
  const pendingWrites = new Map<string, string>();
  const pendingRemovals = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = (): boolean => {
    clearTimer();
    if (pendingWrites.size === 0 && pendingRemovals.size === 0) {
      return true;
    }
    let allOk = true;
    for (const key of pendingRemovals) {
      try {
        backing.removeItem?.(key);
      } catch {
        allOk = false;
      }
    }
    pendingRemovals.clear();

    for (const [key, value] of pendingWrites.entries()) {
      try {
        backing.setItem(key, value);
        pendingWrites.delete(key);
      } catch {
        allOk = false;
      }
    }
    return allOk;
  };

  const scheduleFlush = (): void => {
    if (debounceMs <= 0) {
      flush();
      return;
    }
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      flush();
    }, debounceMs);
  };

  const onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      flush();
    }
  };
  const onPageHide = (): void => {
    flush();
  };

  const bindLifecycle = opts?.bindLifecycle ?? false;
  if (bindLifecycle) {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('beforeunload', onPageHide);
    }
  }

  return {
    getItem: (key) => {
      if (pendingRemovals.has(key)) {
        return null;
      }
      if (pendingWrites.has(key)) {
        return pendingWrites.get(key) ?? null;
      }
      return backing.getItem(key);
    },
    setItem: (key, value) => {
      pendingRemovals.delete(key);
      pendingWrites.set(key, value);
      if (debounceMs <= 0) {
        if (!flush()) {
          throw new Error('storage write failed');
        }
        return;
      }
      scheduleFlush();
    },
    removeItem: (key) => {
      pendingWrites.delete(key);
      pendingRemovals.add(key);
      if (debounceMs <= 0) {
        flush();
        return;
      }
      scheduleFlush();
    },
    flush,
    hasPendingWrite: () => pendingWrites.size > 0 || pendingRemovals.size > 0,
    dispose: () => {
      flush();
      if (bindLifecycle) {
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', onPageHide);
          window.removeEventListener('beforeunload', onPageHide);
        }
      }
    },
  };
}

export function browserMetaStorage(): DebouncedMetaStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return createDebouncedMetaStorage(window.localStorage, {
      debounceMs: SAVE_DEBOUNCE_MS,
      bindLifecycle: true,
    });
  } catch {
    return null;
  }
}

export function memoryMetaStorage(
  initial: Record<string, string> = {},
): TechStorage & { dump: () => Record<string, string>; removeItem: (key: string) => void } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

export function serializeMetaSaveExport<TState>(
  state: TState,
  schemaVersion: number,
  nowMs = Date.now(),
): string {
  const payload: ExportedMetaSaveEnvelope<TState> = {
    format: SAVE_EXPORT_FORMAT,
    schemaVersion,
    exportedAt: new Date(nowMs).toISOString(),
    state,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseMetaSaveImport(
  rawText: string,
  currentSchemaVersion: number,
): ParsedMetaSaveImport {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, message: '导入失败：存档内容为空。' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, message: '导入失败：不是有效的 JSON 存档文件。' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, message: '导入失败：存档结构格式错误。' };
  }
  const obj = parsed as Record<string, unknown>;

  if (obj.format === SAVE_EXPORT_FORMAT) {
    const schemaVersion =
      typeof obj.schemaVersion === 'number' && Number.isFinite(obj.schemaVersion)
        ? Math.floor(obj.schemaVersion)
        : 0;
    if (schemaVersion <= 0) {
      return { ok: false, message: '导入失败：存档缺少有效版本号（schemaVersion）。' };
    }
    if (schemaVersion > currentSchemaVersion) {
      return {
        ok: false,
        message: `导入失败：该存档来自更新版本（v${schemaVersion}），请先更新游戏后再导入。`,
      };
    }
    if (!obj.state || typeof obj.state !== 'object' || Array.isArray(obj.state)) {
      return { ok: false, message: '导入失败：存档内缺少有效进度数据。' };
    }
    return {
      ok: true,
      rawState: obj.state as Record<string, unknown>,
      schemaVersion,
    };
  }

  // 兼容直接导出或旧版裸 MetaState JSON（必须带合法数字 version 与基础字段）
  const rawVer =
    typeof obj.version === 'number' && Number.isFinite(obj.version)
      ? Math.floor(obj.version)
      : 0;
  if (rawVer > 0 && rawVer <= currentSchemaVersion && typeof obj.trophies === 'number') {
    return {
      ok: true,
      rawState: obj,
      schemaVersion: rawVer,
    };
  }

  return { ok: false, message: '导入失败：无法识别的存档格式，请选择本游戏导出的 .json 存档文件。' };
}
