#!/usr/bin/env node
/**
 * 审计：全站无 fallback 的 var(--hf-*) 引用 vs 全局定义
 * 定义来源：
 *   1) src/assets/design-tokens.css 静态声明
 *   2) src/engine/constitution-effect.ts 的 setProperty 动态注入
 *   3) src/App.vue 的样式对象键（pageTransitionDuration 等）
 * 局部 shim（如 DisciplineWorkshop .dw-advice）不算全局定义 —— 只在本范围生效。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', 'project', 'frontend', 'src');

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(ROOT, []);

// ---- 全局定义收集 ----
const globalDefs = new Set();
function collectDefs(file, pattern) {
  let s;
  try { s = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const m of s.matchAll(pattern)) globalDefs.add(m[1]);
}
collectDefs(path.join(ROOT, 'assets/design-tokens.css'), /(--[a-zA-Z0-9_-]+)\s*:/g);
collectDefs(path.join(ROOT, 'engine/constitution-effect.ts'), /setProperty\(\s*'(--[a-zA-Z0-9_-]+)'/g);
collectDefs(path.join(ROOT, 'App.vue'), /'(--[a-zA-Z0-9_-]+)'\s*:/g);

// ---- 引用收集（只统计无 fallback 的） ----
const missing = new Map();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/var\(\s*(--hf-[a-zA-Z0-9_-]+)\s*\)/g)) {
    if (globalDefs.has(m[1])) continue;
    if (!missing.has(m[1])) missing.set(m[1], new Set());
    missing.get(m[1]).add(path.relative(ROOT, f).split(path.sep).join('/'));
  }
}

console.log('=== 全站无 fallback 且全局未定义的 --hf-*（静默失效）===');
if (!missing.size) console.log('（无）');
for (const [k, set] of [...missing].sort((a, b) => b[1].size - a[1].size)) {
  console.log(' ', k, '×', set.size, 'files:', [...set].slice(0, 8).join(', '));
}
