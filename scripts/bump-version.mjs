#!/usr/bin/env node
import fs from 'node:fs';

const slugRaw = (process.env.SLUG || '').trim();
const summary = (process.env.SUMMARY || '').trim();
const highlightsRaw = (process.env.HIGHLIGHTS || '').trim();
if (!slugRaw || !summary) {
  console.error(
    '用法: make bump SLUG=feature-name SUMMARY="本次更新说明" [HIGHLIGHTS="⚔️ 要点1|📜 要点2"] [VER=0.0.169]',
  );
  process.exit(1);
}

const highlights = highlightsRaw
  ? highlightsRaw
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
  : [];

const slug = slugRaw.replace(/^v?\d+\.\d+\.\d+-/, '');
const versionsPath = 'public/versions.json';
const latestPath = 'public/latest.json';
const appVerPath = 'src/ui/appVersion.ts';

const versions = JSON.parse(fs.readFileSync(versionsPath, 'utf8'));
let ver = (process.env.VER || '').trim().replace(/^v/, '');
if (!ver) {
  const cur = (versions[0] && versions[0].version) || '0.0.0';
  const parts = cur.split('.').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`无法自动递增版本号: ${cur}，请显式传入 VER=x.y.z`);
  }
  parts[2] += 1;
  ver = parts.join('.');
}

const id = `v${ver}-${slug}`;
if (versions.some((v) => v.id === id)) {
  throw new Error(`版本 id 已存在: ${id}`);
}

const now = new Date();
const date = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
].join('-');

const entry =
  highlights.length > 0
    ? { id, version: ver, date, highlights, summary }
    : { id, version: ver, date, summary };
versions.unshift(entry);
fs.writeFileSync(versionsPath, JSON.stringify(versions, null, 2) + '\n');
fs.writeFileSync(latestPath, JSON.stringify({ id, version: ver, date }, null, 2) + '\n');

const appVerSrc = fs.readFileSync(appVerPath, 'utf8');
const marker = 'export const CHANGE_LOG: readonly ChangeLogItem[] = [\n';
if (!appVerSrc.includes(marker)) {
  throw new Error('未在 src/ui/appVersion.ts 中找到 CHANGE_LOG 锚点');
}
const headline = highlights[0] ?? summary;
const escaped = headline.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const nextSrc = appVerSrc.replace(marker, `${marker}  { title: '${escaped}' },\n`);
fs.writeFileSync(appVerPath, nextSrc);

console.log(`✓ 已追加版本 ${id} (${date}) 并同步 public/latest.json 与 src/ui/appVersion.ts`);
