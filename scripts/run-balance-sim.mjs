#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

function parseArg(name, fallback) {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const hasFlag = (name) => process.argv.includes(`--${name}`);
const mode = parseArg('mode', 'duel');
const branch = parseArg('branch', 'a');
const matchesPerPair = Number(parseArg('matches', hasFlag('quick') ? '1' : '2')) || 1;
const seed = Number(parseArg('seed', '20261227')) || 20261227;
const heroesRaw = parseArg('heroes', '');
const jsonOut = hasFlag('json');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'idea9-balance-sim-'));
const outFile = path.join(tmpDir, 'balance-sim.mjs');

try {
  await build({
    entryPoints: ['src/core/balanceSimulator.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: outFile,
    define: {
      'import.meta.env.BASE_URL': JSON.stringify('/idea9_pinball/'),
      'import.meta.env.DEV': 'false',
      'import.meta.env.PROD': 'true',
      __APP_VERSION__: JSON.stringify('sim'),
      __GIT_SHA__: JSON.stringify('sim'),
    },
    logLevel: 'silent',
  });

  const mod = await import(pathToFileURL(outFile).href);
  const heroes = heroesRaw
    ? heroesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const report = mod.runHeroBalanceSimulation({
    mode: mode === 'brawl' ? 'brawl' : 'duel',
    branch: branch === 'b' ? 'b' : branch === 'none' ? 'none' : 'a',
    matchesPerPair,
    seed,
    heroes,
  });

  if (jsonOut) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(mod.formatBalanceReport(report));
  }
} finally {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }
}
