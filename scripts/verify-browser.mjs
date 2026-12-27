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
      `✓ 无头浏览器全量自检通过 (${elapsed}s) — boot=${flags.verifyBoot}, heroAppearances=${flags.verifyHeroAppearances || 'n/a'}, skillDemoBlit=${flags.verifySkillDemoBlit || 'n/a'}, exceptions=0`,
    );
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error(`✗ 浏览器自检失败: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
