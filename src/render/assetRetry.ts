import { Assets, type Texture } from 'pixi.js';

export type TextureRetryOpts = {
  /** 失败后的额外重试次数，默认 2（即最多尝试 3 次） */
  retries?: number;
  /** 单次请求超时时间（毫秒），默认 8000 */
  timeoutMs?: number;
  /** 首次重试基础延迟（毫秒），默认 450 */
  retryDelayMs?: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, Math.max(0, ms));
  });
}

function withRetryParam(url: string, attempt: number): string {
  if (attempt <= 0) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${attempt}`;
}

function loadWithTimeout(url: string, timeoutMs: number): Promise<Texture> {
  return new Promise<Texture>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      reject(new Error(`Texture load timeout (${timeoutMs}ms): ${url}`));
    }, timeoutMs);

    Assets.load<Texture>(url).then(
      (tex) => {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        if (!tex) {
          reject(new Error(`Empty texture: ${url}`));
          return;
        }
        resolve(tex);
      },
      (err: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/**
 * 带单次超时保护与指数退避重试的 Pixi Texture 加载器。
 * 弱网/丢包场景下避免单张小图永久 pending 或单次失败直接触发全量回退。
 */
export async function loadTextureWithRetry(url: string, opts: TextureRetryOpts = {}): Promise<Texture> {
  const retries = Math.max(0, opts.retries ?? 2);
  const timeoutMs = Math.max(1500, opts.timeoutMs ?? 8000);
  const baseDelay = Math.max(100, opts.retryDelayMs ?? 450);

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const reqUrl = withRetryParam(url, attempt);
    try {
      return await loadWithTimeout(reqUrl, timeoutMs);
    } catch (err) {
      lastErr = err;
      try {
        if (Assets.cache.has(reqUrl)) {
          Assets.cache.remove(reqUrl);
        }
      } catch {
        // ignore cache cleanup errors
      }
      if (attempt < retries) {
        await sleep(baseDelay * (attempt + 1));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to load texture: ${url}`);
}

/**
 * 带并发上限的异步任务执行器，避免弱网环境下瞬间打爆浏览器连接池。
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  const results = new Array<R>(items.length);
  let cursor = 0;

  const runners = Array.from({ length: limit }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  });

  await Promise.all(runners);
  return results;
}
