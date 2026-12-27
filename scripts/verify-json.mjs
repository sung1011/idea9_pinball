#!/usr/bin/env node
import fs from 'node:fs';

const JSON_FILES = [
  'package.json',
  'tsconfig.json',
  'public/site.webmanifest',
  'public/versions.json',
  'public/latest.json',
];

for (const file of JSON_FILES) {
  JSON.parse(fs.readFileSync(file, 'utf8'));
}

const versions = JSON.parse(fs.readFileSync('public/versions.json', 'utf8'));
if (!Array.isArray(versions) || versions.length === 0) {
  throw new Error('public/versions.json 为空或不是数组');
}

const latest = JSON.parse(fs.readFileSync('public/latest.json', 'utf8'));
if (
  !latest ||
  latest.id !== versions[0].id ||
  latest.version !== versions[0].version ||
  latest.date !== versions[0].date
) {
  throw new Error(
    `public/latest.json 与 public/versions.json 首条不一致: ${JSON.stringify(latest)} vs ${versions[0].id}`,
  );
}

const seen = new Set();
for (const [idx, v] of versions.entries()) {
  if (!v.id || !v.version || !/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !v.summary) {
    throw new Error(`public/versions.json 第 ${idx} 项字段不完整: ${JSON.stringify(v)}`);
  }
  if (v.highlights !== undefined) {
    if (
      !Array.isArray(v.highlights) ||
      v.highlights.length === 0 ||
      v.highlights.some((h) => typeof h !== 'string' || !h.trim() || h.trim().length > 80)
    ) {
      throw new Error(
        `public/versions.json 第 ${idx} 项 highlights 须为非空短句数组（每条 ≤ 80 字）: ${v.id}`,
      );
    }
  }
  if (seen.has(v.id)) {
    throw new Error(`public/versions.json 存在重复 id: ${v.id}`);
  }
  seen.add(v.id);
}

const appVerSrc = fs.readFileSync('src/ui/appVersion.ts', 'utf8');
const m = appVerSrc.match(
  /CHANGE_LOG:\s*readonly\s+ChangeLogItem\[\]\s*=\s*\[\s*\{\s*title:\s*(['"])([\s\S]*?)\1\s*\}/,
);
if (m) {
  const firstTitle = m[2].replace(/\\(['"\\])/g, '$1');
  const expectedHeadline =
    Array.isArray(versions[0].highlights) && versions[0].highlights[0]
      ? versions[0].highlights[0]
      : versions[0].summary;
  if (firstTitle !== expectedHeadline && firstTitle !== versions[0].summary) {
    console.warn('⚠ 提示: versions.json 首条摘要与 appVersion.ts CHANGE_LOG 首条不一致');
  }
}

if (!fs.existsSync('public/sw.js')) {
  throw new Error('缺少 PWA Service Worker 文件: public/sw.js');
}
const swSrc = fs.readFileSync('public/sw.js', 'utf8');
if (!swSrc.includes('ks-static-v1') || !swSrc.includes('/latest.json')) {
  throw new Error('public/sw.js 缺少核心缓存命名空间或 latest.json 绕过策略');
}

console.log(
  `✓ JSON & PWA 校验通过 (versions.json 共 ${versions.length} 条，latest.json 已同步 ${versions[0].version}，sw.js 就绪)`,
);
