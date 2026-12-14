type BootPreHandle = {
  startedAt: number;
  getPct: () => number;
  stop: () => void;
};

export type BootLoader = {
  readonly progress: () => number;
  setProgress: (pct: number, stageText?: string) => void;
  yieldPaint: () => Promise<void>;
  preloadImages: (urls: readonly string[], onOne?: (done: number, total: number) => void) => Promise<void>;
  finish: (opts?: { minShowMs?: number; holdFullMs?: number; fadeMs?: number }) => Promise<void>;
  fail: (message: string) => void;
  dispose: () => void;
};

function clampPct(v: number): number {
  if (!Number.isFinite(v)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(v)));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, Math.max(0, ms));
  });
}

function withRetryQuery(url: string, attempt: number): string {
  if (attempt <= 0) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${attempt}`;
}

function loadOneImageAttempt(url: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

async function loadOneImage(url: string, timeoutMs = 4500, retries = 1): Promise<void> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const ok = await loadOneImageAttempt(withRetryQuery(url, attempt), timeoutMs);
    if (ok) {
      return;
    }
    if (attempt < retries) {
      await sleep(350 * (attempt + 1));
    }
  }
}

/**
 * 进大厅后低优先级静默预热其余立绘/头像，并发限流为 2，不与当前交互争抢弱网连接。
 */
export function prewarmImagesInBackground(urls: readonly string[], concurrency = 2): void {
  const unique = [...new Set(urls.filter(Boolean))];
  if (unique.length === 0) {
    return;
  }
  let cursor = 0;
  const limit = Math.max(1, Math.min(concurrency, unique.length));
  void Promise.all(
    Array.from({ length: limit }, async () => {
      while (cursor < unique.length) {
        const url = unique[cursor];
        cursor += 1;
        await loadOneImage(url, 6000, 1);
        await sleep(80);
      }
    }),
  );
}

/**
 * 接管 index.html 内联首屏加载遮罩（#bootLoader），在引擎自检、纹理装填与大厅立绘预热期间
 * 实时单调推进加载进度条，并在全部资源就绪后执行平滑淡出清理。
 */
export function createBootLoader(customRoot?: HTMLElement | null): BootLoader {
  const pre = (window as unknown as { __ksBootPre?: BootPreHandle }).__ksBootPre;
  const startedAt = pre?.startedAt ?? Date.now();
  let currentPct = clampPct(pre?.getPct?.() ?? 0);
  if (!customRoot && pre) {
    pre.stop();
  }

  const root = customRoot !== undefined ? customRoot : document.getElementById('bootLoader');
  const bgEl = root?.querySelector<HTMLImageElement>('#bootLoaderBg, .bootLoaderBg') ?? null;
  const stageEl = root?.querySelector<HTMLElement>('#bootLoaderStage, .bootLoaderStage') ?? null;
  const pctEl = root?.querySelector<HTMLElement>('#bootLoaderPct, .bootLoaderPct') ?? null;
  const fillEl = root?.querySelector<HTMLElement>('#bootLoaderFill, .bootLoaderFill') ?? null;
  const runnerEl = root?.querySelector<HTMLElement>('#bootLoaderRunner, .bootLoaderRunner') ?? null;
  const errEl = root?.querySelector<HTMLElement>('#bootLoaderErr, .bootLoaderErr') ?? null;
  const errTextEl = root?.querySelector<HTMLElement>('#bootLoaderErrText, .bootLoaderErrText') ?? null;
  const isGlobal = customRoot === undefined;

  if (bgEl && bgEl.complete && bgEl.naturalWidth > 0) {
    bgEl.classList.add('isReady');
  }

  let finished = false;

  const paintDom = (pct: number, stageText?: string): void => {
    const pctStr = `${pct}%`;
    if (fillEl) {
      fillEl.style.width = pctStr;
    }
    if (runnerEl) {
      runnerEl.style.left = pctStr;
    }
    if (pctEl) {
      pctEl.textContent = pctStr;
    }
    if (stageText !== undefined && stageEl) {
      stageEl.textContent = stageText;
    }
    if (root) {
      root.style.setProperty('--boot-pct', pctStr);
      root.setAttribute('aria-valuenow', String(pct));
      root.classList.toggle('hasTrail', pct >= 4);
      root.classList.toggle('isArrived', pct >= 100);
    }
    if (isGlobal) {
      document.documentElement.dataset.bootProgress = String(pct);
    }
  };

  paintDom(currentPct);

  const setProgress = (pct: number, stageText?: string): void => {
    if (finished) {
      return;
    }
    const next = Math.max(currentPct, clampPct(pct));
    currentPct = next;
    paintDom(next, stageText);
  };

  const yieldPaint = (): Promise<void> =>
    new Promise((resolve) => {
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          window.setTimeout(resolve, 0);
        });
      } else {
        window.setTimeout(resolve, 0);
      }
    });

  const preloadImages = async (
    urls: readonly string[],
    onOne?: (done: number, total: number) => void,
  ): Promise<void> => {
    const unique = [...new Set(urls.filter(Boolean))];
    const total = unique.length;
    if (total === 0) {
      return;
    }
    let done = 0;
    let cursor = 0;
    const limit = Math.min(6, total);
    await Promise.all(
      Array.from({ length: limit }, async () => {
        while (cursor < total) {
          const url = unique[cursor];
          cursor += 1;
          await loadOneImage(url);
          done += 1;
          onOne?.(done, total);
        }
      }),
    );
  };

  const dispose = (): void => {
    finished = true;
    root?.remove();
    if (isGlobal) {
      document.getElementById('bootLoaderStyle')?.remove();
      document.documentElement.dataset.bootLoader = 'done';
      document.documentElement.dataset.bootProgress = '100';
    }
  };

  const finish = async (opts?: { minShowMs?: number; holdFullMs?: number; fadeMs?: number }): Promise<void> => {
    if (finished) {
      return;
    }
    setProgress(100, '皇家比武场准备就绪，即将入场！');
    finished = true;

    const minShowMs = opts?.minShowMs ?? 560;
    const holdFullMs = opts?.holdFullMs ?? 170;
    const fadeMs = opts?.fadeMs ?? 380;

    // 等待背景加载图就绪（最多等 260ms，绝不阻塞主流程）
    if (bgEl && !bgEl.complete) {
      await Promise.race([
        new Promise<void>((resolve) => {
          bgEl.addEventListener('load', () => resolve(), { once: true });
          bgEl.addEventListener('error', () => resolve(), { once: true });
        }),
        sleep(260),
      ]);
      bgEl.classList.add('isReady');
    }

    const elapsed = Date.now() - startedAt;
    const waitMs = Math.max(holdFullMs, minShowMs - elapsed);
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    if (root) {
      root.classList.add('isDone');
    }
    if (isGlobal) {
      document.documentElement.dataset.bootLoader = 'fading';
    }
    if (fadeMs > 0) {
      await sleep(fadeMs);
    }
    dispose();
  };

  const fail = (message: string): void => {
    if (errTextEl) {
      errTextEl.textContent = message;
    }
    if (errEl) {
      errEl.classList.add('isOn');
    }
    if (stageEl) {
      stageEl.textContent = '加载遇到问题';
    }
    if (isGlobal) {
      document.documentElement.dataset.bootLoader = 'error';
    }
  };

  return {
    progress: () => currentPct,
    setProgress,
    yieldPaint,
    preloadImages,
    finish,
    fail,
    dispose,
  };
}

/** 轻量自检：验证加载进度单调不回退、边界钳制、阶段文案更新与报错/销毁状态。 */
export function verifyBootLoader(): void {
  const assert = (cond: boolean, msg: string): void => {
    if (!cond) {
      throw new Error(`[verifyBootLoader] ${msg}`);
    }
  };

  const mock = document.createElement('div');
  mock.className = 'bootLoader';
  mock.innerHTML =
    '<span class="bootLoaderStage"></span><span class="bootLoaderPct"></span><div class="bootLoaderFill"></div><div class="bootLoaderRunner"></div><div class="bootLoaderErr"><span class="bootLoaderErrText"></span></div>';
  document.body.appendChild(mock);

  try {
    const loader = createBootLoader(mock);
    loader.setProgress(28, '正在校验规则');
    assert(
      loader.progress() === 28 &&
        mock.querySelector('.bootLoaderPct')?.textContent === '28%' &&
        mock.querySelector('.bootLoaderStage')?.textContent === '正在校验规则' &&
        (mock.querySelector('.bootLoaderFill') as HTMLElement).style.width === '28%' &&
        (mock.querySelector('.bootLoaderRunner') as HTMLElement).style.left === '28%' &&
        mock.classList.contains('hasTrail'),
      'setProgress 应同步更新百分比、阶段文字、冲锋残影宽度与骑士冲锋位置',
    );

    // 单调递增保护：传入更低值不应倒退
    loader.setProgress(12, '不应倒退');
    assert(loader.progress() === 28, '加载进度条不得出现倒退');

    // 上限钳制与冲线态
    loader.setProgress(145, '装填完成');
    assert(
      loader.progress() === 100 &&
        mock.getAttribute('aria-valuenow') === '100' &&
        (mock.querySelector('.bootLoaderRunner') as HTMLElement).style.left === '100%' &&
        mock.classList.contains('isArrived'),
      '进度上限应钳制在 100% 并触发终点冲线态',
    );

    // 异常提示态
    loader.fail('网络异常');
    assert(
      Boolean(mock.querySelector('.bootLoaderErr')?.classList.contains('isOn')) &&
        mock.querySelector('.bootLoaderErrText')?.textContent === '网络异常',
      'fail 应展示错误提示条与异常文案',
    );

    loader.dispose();
    assert(!document.body.contains(mock), 'dispose 应将加载遮罩从 DOM 清理');
  } finally {
    if (document.body.contains(mock)) {
      mock.remove();
    }
  }
}
