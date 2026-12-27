/* eslint-disable no-restricted-globals */
// 骑士冲杀 PWA Service Worker：哈希资源缓存优先秒开、HTML 离线兜底、latest.json/versions.json 永远走网络不陈旧。
const STATIC_CACHE = 'ks-static-v1';
const SHELL_CACHE = 'ks-shell-v1';
const VALID_CACHES = new Set([STATIC_CACHE, SHELL_CACHE]);
const MAX_MEDIA_ENTRIES = 160;

function isControlBypassUrl(url) {
  const path = url.pathname;
  if (
    path.endsWith('/latest.json') ||
    path.endsWith('/versions.json') ||
    path.endsWith('/sw.js')
  ) {
    return true;
  }
  if (url.searchParams.has('verify') || url.searchParams.has('_reload')) {
    return true;
  }
  return false;
}

function isImmutableHashedAsset(url) {
  return /\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(url.pathname);
}

function isStaticMediaAsset(url) {
  return /\.(webp|png|jpg|jpeg|svg|ico|woff2?|mp3|ogg|wav|webmanifest)$/i.test(url.pathname);
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) {
      return;
    }
    const overflow = keys.length - maxEntries;
    for (let i = 0; i < overflow; i += 1) {
      await cache.delete(keys[i]);
    }
  } catch {
    // ignore quota errors
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        cache.addAll(['./', './index.html', './site.webmanifest', './icon192.png']).catch(() => {}),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!VALID_CACHES.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          }),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') {
    return;
  }
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) {
    return;
  }
  if (isControlBypassUrl(url)) {
    return;
  }

  // 1) 导航/HTML：网络优先，离线或弱网超时自动回退缓存壳页
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors')) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(req)) ||
            (await cache.match('./index.html')) ||
            (await cache.match('./')) ||
            new Response('当前处于离线状态，请联网刷新重试。', {
              status: 503,
              headers: { 'content-type': 'text/plain; charset=utf-8' },
            })
          );
        }),
    );
    return;
  }

  // 2) Vite 内容哈希 JS/CSS：缓存优先（带哈希天然不可变，二次访问 0ms 秒开）
  if (isImmutableHashedAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) {
          return hit;
        }
        const resp = await fetch(req);
        if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors')) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      }),
    );
    return;
  }

  // 3) 静态美术/图标/清单：缓存优先并后台静默更新（Stale-While-Revalidate + 数量封顶防爆盘）
  if (isStaticMediaAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const netPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors')) {
              cache
                .put(req, resp.clone())
                .then(() => trimCache(STATIC_CACHE, MAX_MEDIA_ENTRIES))
                .catch(() => {});
            }
            return resp;
          })
          .catch(() => undefined);
        if (hit) {
          return hit;
        }
        const fresh = await netPromise;
        return fresh || new Response('', { status: 504 });
      }),
    );
  }
});
