#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const BASE_PATH = '/idea9_pinball/';
const TIMEOUT_MS = Number(process.env.VERIFY_TIMEOUT_MS || 45_000);

function findChrome() {
  const candidates = [
    process.env.CHROME,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) {
      return bin;
    }
  }
  throw new Error(
    `未找到可用的 Chrome/Chromium 可执行文件，可通过环境变量 CHROME=/path/to/chrome 指定。尝试路径: ${candidates.join(', ')}`,
  );
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForHttp(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`等待服务就绪超时: ${url}`);
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          } else {
            entry.resolve(msg.result);
          }
        }
      } else if (msg.method) {
        const handlers = this.events.get(msg.method);
        if (handlers) {
          for (const fn of handlers) {
            fn(msg.params);
          }
        }
      }
    });
  }

  on(method, fn) {
    let set = this.events.get(method);
    if (!set) {
      set = new Set();
      this.events.set(method, set);
    }
    set.add(fn);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', (err) => reject(err), { once: true });
  });
  return new CdpClient(ws);
}

async function main() {
  if (!fs.existsSync('dist/index.html')) {
    throw new Error('dist/index.html 不存在，请先执行 npm run build');
  }

  const chromeBin = findChrome();
  const previewPort = await getFreePort();
  const debugPort = await getFreePort();
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'idea9-chrome-verify-'));

  let serverProc = null;
  let chromeProc = null;
  let cdp = null;

  const cleanup = () => {
    cdp?.close();
    if (chromeProc && !chromeProc.killed) {
      chromeProc.kill('SIGKILL');
    }
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(143);
  });

  try {
    const viteBin = path.resolve('node_modules/.bin/vite');
    serverProc = spawn(
      viteBin,
      ['preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const previewUrl = `http://127.0.0.1:${previewPort}${BASE_PATH}`;
    await waitForHttp(previewUrl);

    const chromeArgs = [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--window-size=1280,720',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${tmpProfile}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ];
    chromeProc = spawn(chromeBin, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

    const listUrl = `http://127.0.0.1:${debugPort}/json/list`;
    await waitForHttp(listUrl, 15_000);
    const targets = await (await fetch(listUrl)).json();
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) {
      throw new Error(`未找到可用的 Chrome Page target: ${JSON.stringify(targets)}`);
    }

    cdp = await connectCdp(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Log.enable');

    const exceptions = [];
    const consoleErrors = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc =
        params?.exceptionDetails?.exception?.description ||
        params?.exceptionDetails?.text ||
        JSON.stringify(params);
      exceptions.push(desc);
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    const targetUrl = `${previewUrl}?verify=1`;
    const startedAt = Date.now();
    await cdp.send('Page.navigate', { url: targetUrl });

    let flags = null;
    while (Date.now() - startedAt < TIMEOUT_MS) {
      if (exceptions.length > 0) {
        throw new Error(`浏览器运行期间出现未捕获 JS 异常:\n${exceptions.join('\n')}`);
      }
      const evalRes = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const ds = document.documentElement.dataset;
          const errEl = document.querySelector('.bootLoadErr, #bootErrMsg');
          return {
            verifyBoot: ds.verifyBoot || '',
            verifyHeroAppearances: ds.verifyHeroAppearances || '',
            verifySkillDemoBlit: ds.verifySkillDemoBlit || '',
            bootErr: errEl && errEl.textContent ? errEl.textContent.trim() : '',
          };
        })()`,
        returnByValue: true,
      });
      flags = evalRes?.result?.value || null;
      if (flags?.verifyBoot === 'ok') {
        // Wait briefly for async post-boot verify flags (hero appearances & skill demo blit)
        if (
          flags.verifyHeroAppearances === 'ok' &&
          (!flags.verifySkillDemoBlit || flags.verifySkillDemoBlit === 'ok')
        ) {
          break;
        }
        if (Date.now() - startedAt > 12_000 && flags.verifyHeroAppearances === 'ok') {
          break;
        }
      }
      if (flags?.verifyBoot && flags.verifyBoot !== 'ok') {
        throw new Error(`启动自检返回失败状态: ${JSON.stringify(flags)}`);
      }
      if (flags?.bootErr && flags.bootErr.includes('失败')) {
        throw new Error(`启动界面报错: ${flags.bootErr}`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    if (!flags || flags.verifyBoot !== 'ok') {
      throw new Error(
        `启动自检超时 (${TIMEOUT_MS}ms)，当前标志: ${JSON.stringify(flags)}；控制台错误: ${consoleErrors.join(' | ')}`,
      );
    }
    if (exceptions.length > 0) {
      throw new Error(`浏览器存在未捕获异常:\n${exceptions.join('\n')}`);
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(
      `✓ 无头浏览器启动自检通过 (${elapsed}s) — boot=${flags.verifyBoot}, heroAppearances=${flags.verifyHeroAppearances || 'n/a'}, skillDemoBlit=${flags.verifySkillDemoBlit || 'n/a'}, exceptions=0`,
    );

    // 第二阶段：生产模式（不带 ?verify=1）校验 PWA Service Worker 注册、缓存命中、大厅模块化交互与懒加载分包
    await cdp.send('Network.enable');
    const badResponses = [];
    cdp.on('Network.responseReceived', (params) => {
      const status = params?.response?.status ?? 0;
      const url = params?.response?.url ?? '';
      if (status >= 400 && url.startsWith(previewUrl)) {
        badResponses.push(`${status} ${url}`);
      }
    });

    const prodExceptionsBefore = exceptions.length;
    const prodConsoleBefore = consoleErrors.length;
    await cdp.send('Page.navigate', { url: previewUrl });

    const prodStart = Date.now();
    let prodReady = false;
    while (Date.now() - prodStart < 20_000) {
      const checkRes = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const ok = Boolean(
            document.querySelector('.lobbyTopBeam') &&
            document.querySelector('.lobbyStandeeWrap') &&
            document.querySelector('.lobbyHexBadge') &&
            document.querySelector('.lobbyModeCardA') &&
            document.querySelector('.lobbyStartCtaA')
          );
          return ok;
        })()`,
        returnByValue: true,
      });
      if (checkRes?.result?.value === true) {
        prodReady = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!prodReady) {
      throw new Error('生产模式主大厅关键元素未在 20s 内渲染就绪');
    }

    // 等待 Service Worker 注册并激活
    const swRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        if (!('serviceWorker' in navigator)) {
          return { supported: false, count: 0, caches: [] };
        }
        const deadline = Date.now() + 8000;
        let regs = [];
        while (Date.now() < deadline) {
          regs = await navigator.serviceWorker.getRegistrations();
          if (regs.length > 0 && regs.some((r) => r.active)) {
            break;
          }
          await new Promise((r) => setTimeout(r, 150));
        }
        const cacheKeys = 'caches' in window ? await caches.keys() : [];
        return {
          supported: true,
          count: regs.length,
          scripts: regs.map((r) => r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || ''),
          caches: cacheKeys,
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const swInfo = swRes?.result?.value;
    if (!swInfo || !swInfo.supported || swInfo.count < 1 || !swInfo.caches.includes('ks-shell-v1')) {
      throw new Error(`PWA Service Worker 未正常激活或预缓存缺失: ${JSON.stringify(swInfo)}`);
    }

    // 验证模块化大厅交互：技能气泡、玩法抽屉、懒加载「骑士名册」分包、设置页版本 PWA 状态
    const uiRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        document.querySelector('.lobbyHexBadge')?.click();
        await sleep(80);
        const skillPopOpen = Boolean(document.querySelector('.lobbySkillPopover'));
        document.querySelector('.lobbySkillPopClose')?.click();
        await sleep(60);

        document.querySelector('.lobbyModeCardA')?.click();
        await sleep(80);
        const modeDrawerOpen = Boolean(document.querySelector('.lobbyModeDrawer.isOpen'));
        document.querySelector('.lobbyModeDrawer .lobbySkillPopClose')?.click();
        await sleep(60);

        document.querySelector('[data-lobby-nav="knights"]')?.click();
        let knightsLoaded = false;
        const kStart = Date.now();
        while (Date.now() - kStart < 8000) {
          if (document.querySelector('.armoryRosterList, .knightsRosterCard, .armoryHeroDetail')) {
            knightsLoaded = true;
            break;
          }
          await sleep(100);
        }

        document.querySelector('[data-lobby-nav="astrolabe"]')?.click();
        let astrolabeLoaded = false;
        const aStart = Date.now();
        while (Date.now() - aStart < 8000) {
          if (document.querySelector('[data-astrolabe-tab] .astroSvg')) {
            astrolabeLoaded = true;
            break;
          }
          await sleep(100);
        }
        let astrolabeRotated = false;
        if (astrolabeLoaded) {
          const rotBtn = document.querySelector('[data-astro-rotate="cw"]');
          rotBtn?.click();
          await sleep(90);
          astrolabeRotated = Boolean(document.querySelector('[data-astrolabe-tab] .astroSvg'));
        }

        document.querySelector('.lobbyBackHomeBtnA')?.click();
        await sleep(120);
        const backToPlay = Boolean(document.querySelector('.lobbyStandeeWrap'));

        document.querySelector('button[aria-label="设置"]')?.click();
        await sleep(120);
        const verTab = Array.from(document.querySelectorAll('.settingsTabBtn, button')).find(
          (b) => b.textContent && b.textContent.trim() === '版本',
        );
        verTab?.click();
        await sleep(120);
        const settingsText = document.querySelector('.settingsOverlay')?.textContent || '';
        const hasPwaLabel = settingsText.includes('PWA 离线缓存已就绪') || settingsText.includes('PWA 静态加速已启用');
        const staticCache = 'caches' in window ? await caches.open('ks-static-v1') : null;
        const staticKeys = staticCache ? (await staticCache.keys()).map((r) => r.url) : [];
        return {
          skillPopOpen,
          modeDrawerOpen,
          knightsLoaded,
          astrolabeLoaded,
          astrolabeRotated,
          backToPlay,
          hasPwaLabel,
          staticCount: staticKeys.length,
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const ui = uiRes?.result?.value;
    if (
      !ui?.skillPopOpen ||
      !ui?.modeDrawerOpen ||
      !ui?.knightsLoaded ||
      !ui?.astrolabeLoaded ||
      !ui?.astrolabeRotated ||
      !ui?.backToPlay ||
      !ui?.hasPwaLabel ||
      !(ui?.staticCount >= 1)
    ) {
      throw new Error(`生产模式大厅交互或懒加载校验失败: ${JSON.stringify(ui)}；异常响应: ${badResponses.join('; ')}`);
    }

    const newExceptions = exceptions.slice(prodExceptionsBefore);
    const newConsoleErrors = consoleErrors.slice(prodConsoleBefore);
    if (badResponses.length > 0 || newExceptions.length > 0 || newConsoleErrors.length > 0) {
      throw new Error(
        `生产模式存在异常响应/错误: badResponses=${JSON.stringify(badResponses)}, exceptions=${JSON.stringify(newExceptions)}, consoleErrors=${JSON.stringify(newConsoleErrors)}`,
      );
    }

    console.log(
      `✓ 生产模式 PWA & 大厅交互校验通过 — sw=${swInfo.count}, caches=[${swInfo.caches.join(',')}], staticCached=${ui.staticCount}, knightsLazy=ok, astrolabeLazy=ok, pwaStatus=ok, badResponses=0`,
    );

    // 第三阶段：双端布局、触控热区与移动端横屏 (844×390) 触屏滚屏回归守卫
    const phase3ExceptionsBefore = exceptions.length;
    const phase3ConsoleBefore = consoleErrors.length;

    // 3A) 桌面端 1280×720：设置弹窗、玩法抽屉与圣印星盘内无 <30px 微型按钮且严禁越出视口
    const deskAuditRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const auditBox = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return { found: false, tinyBtns: ['missing'], overflow: true };
          const r = el.getBoundingClientRect();
          const overflow = r.top < -2 || r.left < -2 || r.bottom > window.innerHeight + 2 || r.right > window.innerWidth + 2;
          const tinyBtns = [];
          for (const b of el.querySelectorAll('button')) {
            const st = getComputedStyle(b);
            if (st.display === 'none' || st.visibility === 'hidden') continue;
            const br = b.getBoundingClientRect();
            if (br.width === 0 || br.height === 0) continue;
            if (Math.min(br.width, br.height) < 29.5) {
              tinyBtns.push((b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 24) + '(' + Math.round(br.width) + 'x' + Math.round(br.height) + ')');
            }
          }
          return { found: true, tinyBtns, overflow };
        };
        // 当前设置弹窗已开启，切回「常规」页巡检全部设置开关按钮
        const generalTab = Array.from(document.querySelectorAll('.settingsTabBtn, button')).find(
          (b) => b.textContent && b.textContent.trim() === '常规',
        );
        generalTab?.click();
        await sleep(80);
        const settingsAudit = auditBox('.settingsPanel');
        document.querySelector('.settingsClose')?.click();
        await sleep(80);

        document.querySelector('.lobbyModeCardA')?.click();
        await sleep(100);
        const drawerAudit = auditBox('.lobbyModeDrawer.isOpen');
        document.querySelector('.lobbyModeDrawer .lobbySkillPopClose')?.click();
        await sleep(60);

        document.querySelector('[data-lobby-nav="knights"]')?.click();
        await sleep(100);
        document.querySelector('[data-lobby-nav="astrolabe"]')?.click();
        await sleep(120);
        const astrolabeAudit = auditBox('[data-astrolabe-tab]');
        document.querySelector('.lobbyBackHomeBtnA')?.click();
        await sleep(80);

        return { settingsAudit, drawerAudit, astrolabeAudit };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const deskAudit = deskAuditRes?.result?.value;
    if (
      !deskAudit?.settingsAudit?.found ||
      deskAudit.settingsAudit.overflow ||
      deskAudit.settingsAudit.tinyBtns.length > 0 ||
      !deskAudit?.drawerAudit?.found ||
      deskAudit.drawerAudit.overflow ||
      deskAudit.drawerAudit.tinyBtns.length > 0 ||
      !deskAudit?.astrolabeAudit?.found ||
      deskAudit.astrolabeAudit.overflow ||
      deskAudit.astrolabeAudit.tinyBtns.length > 0
    ) {
      throw new Error(`桌面端 1280×720 热区/布局守卫失败: ${JSON.stringify(deskAudit)}`);
    }

    // 3B) 移动端横屏 844×390（触摸仿真）：校验零越界、弹窗/抽屉/名册/圣印星盘滚屏区均放行 pan-y
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 844,
      height: 390,
      deviceScaleFactor: 2,
      mobile: true,
      screenOrientation: { type: 'landscapePrimary', angle: 90 },
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 5,
    });
    await new Promise((r) => setTimeout(r, 180));

    const mobAuditRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const hOverflow = document.documentElement.scrollWidth > vw + 2;
        const checkBox = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return { found: false, overflow: true, touchAction: 'missing' };
          const r = el.getBoundingClientRect();
          const st = getComputedStyle(el);
          return {
            found: true,
            overflow: r.top < -2 || r.left < -2 || r.bottom > vh + 2 || r.right > vw + 2,
            touchAction: st.touchAction,
          };
        };

        document.querySelector('.lobbyModeCardA')?.click();
        await sleep(100);
        const drawer = checkBox('.lobbyModeDrawer.isOpen');
        document.querySelector('.lobbyModeDrawer .lobbySkillPopClose')?.click();
        await sleep(60);

        document.querySelector('button[aria-label="设置"]')?.click();
        await sleep(100);
        const settings = checkBox('.settingsPanel');
        document.querySelector('.settingsClose')?.click();
        await sleep(60);

        document.querySelector('[data-lobby-nav="knights"]')?.click();
        let scrollTrap = null;
        const kStart = Date.now();
        while (Date.now() - kStart < 6000) {
          const scroller = document.querySelector('.armorySkillsScroller, .armorySkillDescPane');
          if (scroller) {
            const ta = getComputedStyle(scroller).touchAction;
            scrollTrap = ta === 'none' ? scroller.className + ':' + ta : null;
            break;
          }
          await sleep(100);
        }

        document.querySelector('[data-lobby-nav="astrolabe"]')?.click();
        await sleep(120);
        const astroBoard = checkBox('[data-astrolabe-tab]');
        const astroScroller = document.querySelector('.astroDetailScroll, .astroBagList');
        const astroTouchAction = astroScroller ? getComputedStyle(astroScroller).touchAction : 'missing';
        const astroHOverflow = document.documentElement.scrollWidth > vw + 2;

        document.querySelector('.lobbyBackHomeBtnA')?.click();
        await sleep(100);

        return { vw, vh, hOverflow, drawer, settings, scrollTrap, astroBoard, astroTouchAction, astroHOverflow };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const mob = mobAuditRes?.result?.value;
    const touchOk = (ta) => typeof ta === 'string' && ta !== 'none' && ta !== 'missing';
    if (
      !mob ||
      mob.hOverflow ||
      mob.astroHOverflow ||
      !mob.drawer?.found ||
      mob.drawer.overflow ||
      !touchOk(mob.drawer.touchAction) ||
      !mob.settings?.found ||
      mob.settings.overflow ||
      !touchOk(mob.settings.touchAction) ||
      !mob.astroBoard?.found ||
      mob.astroBoard.overflow ||
      !touchOk(mob.astroTouchAction) ||
      mob.scrollTrap
    ) {
      throw new Error(`移动端横屏 844×390 布局与触屏滚屏守卫失败: ${JSON.stringify(mob)}`);
    }

    const phase3Exceptions = exceptions.slice(phase3ExceptionsBefore);
    const phase3ConsoleErrors = consoleErrors.slice(phase3ConsoleBefore);
    if (phase3Exceptions.length > 0 || phase3ConsoleErrors.length > 0) {
      throw new Error(
        `双端布局守卫期间出现异常: exceptions=${JSON.stringify(phase3Exceptions)}, consoleErrors=${JSON.stringify(phase3ConsoleErrors)}`,
      );
    }

    console.log(
      `✓ 双端布局与触屏滚屏回归守卫通过 — desktop(1280×720) tinyBtns=0 overflow=0 (settings+drawer+astrolabe), mobile(${mob.vw}×${mob.vh}) overflow=0 touchScroll=[drawer:${mob.drawer.touchAction}, settings:${mob.settings.touchAction}, astrolabe:${mob.astroTouchAction}] scrollTrap=none`,
    );
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error(`✗ 浏览器自检失败: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
