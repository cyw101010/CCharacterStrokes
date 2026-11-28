#!/usr/bin/env node
// 把 licenses.json 同步成 D1 可执行的 seed.sql（已存在的卡密不覆盖）
// 用法：node worker/seed.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STORE = path.join(HERE, '..', 'licenses.json');
const OUT = path.join(HERE, 'seed.sql');

const store = JSON.parse(fs.readFileSync(STORE, 'utf8'));
const codes = Array.isArray(store.codes) ? store.codes : [];

const esc = (value) => String(value ?? '').replace(/'/g, "''");

const lines = [
  '-- 由 worker/seed.mjs 生成，请勿手改',
  '-- 已存在的卡密不会被覆盖，可重复执行'
];

for (const item of codes) {
  const status = ['unused', 'used', 'revoked'].includes(item.status) ? item.status : 'unused';
  lines.push(
    `INSERT OR IGNORE INTO licenses (code, serial, status, note) VALUES ('${esc(item.code)}', ${Number(item.serial) || 0}, '${status}', '${esc(item.note)}');`
  );
}

fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`已生成 ${codes.length} 条卡密的 SQL → ${OUT}`);
