#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { test } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'idea9-node-verifies-'));
const outFile = path.join(tmpDir, 'node-verifies.mjs');

try {
  await build({
    entryPoints: ['src/core/runNodeVerifies.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: outFile,
    define: {
      'import.meta.env.BASE_URL': JSON.stringify('/idea9_pinball/'),
      'import.meta.env.DEV': 'false',
      'import.meta.env.PROD': 'true',
      __APP_VERSION__: JSON.stringify('test'),
      __GIT_SHA__: JSON.stringify('test'),
    },
    logLevel: 'silent',
  });

  const mod = await import(pathToFileURL(outFile).href);
  const cases = mod.NODE_VERIFY_CASES;
  if (!Array.isArray(cases) || cases.length === 0) {
    throw new Error('NODE_VERIFY_CASES 为空');
  }

  for (const item of cases) {
    test(item.name, async () => {
      await item.run();
    });
  }
} finally {
  process.on('exit', () => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  });
}
