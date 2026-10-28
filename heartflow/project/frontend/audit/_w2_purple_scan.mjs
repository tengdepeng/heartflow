// W2 第29批：弱化紫族（accent-text-rgb 低 alpha）数据驱动定位
// 从 post26 FULL 深/浅 JSON 反查「实测失败且 color 是紫族低 alpha」的元素，
// 聚合到 cls + 归因文件 + 路由，排除并行脏文件。只改这些，不盲改 51 文件。
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const BASE = 'E:/Heartflow/heartflow/project/frontend';
const SRC = `${BASE}/src`;

// 并行脏集（实时）
const dirty = new Set();
try {
  const out = execSync('git diff HEAD --name-only -- heartflow/project/frontend/src/', {
    cwd: 'E:/Heartflow', encoding: 'utf8', maxBuffer: 1 << 28,
  });
  for (const p of out.split('\n')) {
    const s = p.trim();
    if (s) dirty.add(s.replace(/^heartflow\/project\/frontend\/src\//, ''));
  }
} catch { /* ignore */ }
console.log(`并行脏集: ${dirty.size} 个文件`);

// 倒排索引
const files = execSync(
  `find ${SRC} \\( -name '*.vue' -o -name '*.css' \\) -not -path '*/node_modules/*' -not -path '*/__tests__/*'`,
  { encoding: 'utf8', maxBuffer: 1 << 28 }
).split('\n').filter(Boolean);
const clsFiles = new Map();
const reCls = /\.([a-zA-Z_][a-zA-Z0-9_-]*)/g;
for (const f of files) {
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch { continue; }
  let m;
  while ((m = reCls.exec(txt))) {
    const c = m[1];
    if (!clsFiles.has(c)) clsFiles.set(c, []);
    const rel = f.replace(SRC + '/', '');
    if (!clsFiles.get(c).includes(rel)) clsFiles.get(c).push(rel);
  }
}

// 紫族识别：accent-text-rgb 深(157,145,244) / 浅(32,20,123)，alpha < 0.8
const PURPLE = /^rgba\(\s*(157,\s*145,\s*244|32,\s*20,\s*123)\s*,\s*0?\.(\d+)\s*\)$/;

const rows = new Map();
for (const [pf, label] of [
  ['ui_probe_deep_v5_full_post26.json', 'deep'],
  ['ui_probe_light_v5_full_post26.json', 'light'],
]) {
  const probe = JSON.parse(fs.readFileSync(`${BASE}/audit/${pf}`, 'utf8'));
  for (const r of Object.keys(probe)) {
    for (const el of (probe[r] || [])) {
      if (!el.wcagFail) continue;
      const m = PURPLE.exec((el.color || '').trim());
      if (!m) continue;
      const alpha = parseFloat('0.' + m[2]);
      const cls = el.cls || '(none)';
      let file = 'UNDEF';
      if (clsFiles.has(cls)) {
        const arr = clsFiles.get(cls);
        file = arr.length === 1 ? arr[0] : 'MULTI:' + arr.join('|');
      }
      const key = `${file}::${cls}`;
      if (!rows.has(key)) rows.set(key, { file, cls, deep: 0, light: 0, alpha: new Set(), bg: new Set(), routes: new Set(), minR: 99 });
      const e = rows.get(key);
      e[label]++;
      e.alpha.add(alpha);
      e.bg.add(el.bgColor);
      e.routes.add(r);
      e.minR = Math.min(e.minR, el.ratio || 0);
    }
  }
}

const all = [...rows.values()].map((e) => ({
  ...e,
  total: e.deep + e.light,
  alphas: [...e.alpha].sort().join('/'),
  bgs: [...e.bg].slice(0, 3).join(' '),
  dirty: dirty.has(e.file),
}));

const clean = all.filter((x) => !x.dirty).sort((a, b) => b.total - a.total);
const dirt = all.filter((x) => x.dirty).sort((a, b) => b.total - a.total);

console.log(`\n########## 紫族低 alpha 实测失败 · 干净文件（可改）##########`);
console.log(`合计 ${clean.length} 个类 / ${clean.reduce((s, x) => s + x.total, 0)} 处元素`);
const byFile = new Map();
for (const x of clean) byFile.set(x.file, (byFile.get(x.file) || 0) + x.total);
console.log(`\n--- 按文件聚合（${byFile.size} 个文件）---`);
for (const [f, n] of [...byFile.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(4)}  ${f}`);
}
console.log(`\n--- 明细 TOP 40 ---`);
for (const x of clean.slice(0, 40)) {
  console.log(`  ${String(x.total).padStart(3)} (深${x.deep}/浅${x.light}) α=${x.alphas} minR=${x.minR.toFixed(2)} ${x.file}\n        .${x.cls}  bg=${x.bgs}  routes=${x.routes.size}`);
}
console.log(`\n########## 并行脏文件（跳过）##########`);
for (const x of dirt) console.log(`  ${String(x.total).padStart(3)}  ${x.file}  .${x.cls}`);

// 输出可执行的修改清单
fs.writeFileSync(`${BASE}/audit/_w2_purple_targets.json`, JSON.stringify({
  clean: clean.map((x) => ({ file: x.file, cls: x.cls, alphas: [...x.alpha], total: x.total })),
  dirty: dirt.map((x) => ({ file: x.file, cls: x.cls })),
}, null, 2), 'utf8');
console.log(`\n已写 audit/_w2_purple_targets.json`);
