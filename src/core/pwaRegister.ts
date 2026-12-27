export type SwCacheStrategy =
  | 'network-only'
  | 'network-first'
  | 'cache-first'
  | 'stale-while-revalidate';

export const PWA_STATIC_CACHE_PREFIX = 'ks-static-v1';
export const PWA_SHELL_CACHE_PREFIX = 'ks-shell-v1';

/**
 * 与 public/sw.js 严格对齐的缓存策略判定纯函数（供单测校验不漂移）：
 * - latest.json / versions.json / sw.js / ?verify=1 / ?_reload=：永不缓存（确保版本热更检测实时精准）
 * - 导航 HTML：网络优先 + 离线壳页回退
 * - Vite 内容哈希 /assets/*-[hash].(js|css)：缓存优先 0ms 秒开
 * - 美术贴图/图标/清单：Stale-While-Revalidate
 */
export function resolveSwCacheStrategy(
  urlStr: string,
  requestMode: 'navigate' | 'cors' | 'no-cors' | 'same-origin' = 'same-origin',
): SwCacheStrategy {
  let url: URL;
  try {
    url = new URL(urlStr, 'https://example.invalid');
  } catch {
    return 'network-only';
  }
  const path = url.pathname;
  if (
    path.endsWith('/latest.json') ||
    path.endsWith('/versions.json') ||
    path.endsWith('/sw.js') ||
    url.searchParams.has('verify') ||
    url.searchParams.has('_reload')
  ) {
    return 'network-only';
  }
  if (requestMode === 'navigate' || path.endsWith('/') || path.endsWith('/index.html')) {
    return 'network-first';
  }
  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(path)) {
    return 'cache-first';
  }
  if (/\.(webp|png|jpg|jpeg|svg|ico|woff2?|mp3|ogg|wav|webmanifest)$/i.test(path)) {
    return 'stale-while-revalidate';
  }
  return 'network-only';
}

export function isSwRegistrationEligible(opts: {
  isDev: boolean;
  search: string;
  protocol: string;
  hostname: string;
  hasServiceWorker: boolean;
}): boolean {
  if (!opts.hasServiceWorker) {
    return false;
  }
  const params = new URLSearchParams(opts.search);
  if (params.has('verify')) {
    return false;
  }
  if (opts.isDev && !params.has('sw')) {
    return false;
  }
  const isLocal =
    opts.hostname === 'localhost' || opts.hostname === '127.0.0.1' || opts.hostname === '[::1]';
  return opts.protocol === 'https:' || isLocal;
}

let swRegistered = false;

export function isPwaOfflineReady(): boolean {
  return (
    swRegistered ||
    (typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      Boolean(navigator.serviceWorker.controller))
  );
}

/** 生产环境页面就绪后静默注册 Service Worker，支持弱网/离线秒开且不阻塞首帧渲染。 */
export function registerPwaServiceWorker(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return;
  }
  const eligible = isSwRegistrationEligible({
    isDev: Boolean(typeof import.meta !== 'undefined' && import.meta.env?.DEV),
    search: window.location.search,
    protocol: window.location.protocol,
    hostname: window.location.hostname,
    hasServiceWorker: 'serviceWorker' in navigator,
  });
  if (!eligible) {
    return;
  }
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const swUrl = `${base}sw.js`;
  const run = (): void => {
    void navigator.serviceWorker
      .register(swUrl, { scope: base })
      .then((reg) => {
        swRegistered = true;
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      })
      .catch(() => {
        // 浏览器禁用或受限沙箱环境静默降级，不影响主流程
      });
  };
  if (document.readyState === 'complete') {
    run();
  } else {
    window.addEventListener('load', run, { once: true });
  }
}
