const fs = require('fs'), path = require('path'), cp = require('child_process');

const cls = Object.create(null);
for (const f of ['_w2_b8_deep_v5.json', '_w2_b8_light_v5.json']) {
  const D = JSON.parse(fs.readFileSync('audit/' + f, 'utf8'));
  for (const [r, items] of Object.entries(D))
    for (const it of items) if (it.wcagFail) cls[it.cls] = (cls[it.cls] || 0) + 1;
}

// dirty: git status --short 输出相对 toplevel，形如 " M heartflow/project/frontend/src/..."
const dirty = new Set(
  cp.execFileSync('git', ['-C', 'E:/Heartflow', 'status', '--short']).toString()
    .split('\n').filter(Boolean)
    .map(l => l.slice(3).trim().replace(/^"|"$/g, '').replace(/\\/g, '/'))
);
console.log('dirty 文件数:', dirty.size);

// 一次性遍历 src 下 .vue
const root = 'src';
const vueFiles = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '__tests__') walk(p); }
    else if (e.name.endsWith('.vue')) vueFiles.push(p);
  }
})(root);
console.log('扫描 .vue 文件:', vueFiles.length);

const names = Object.keys(cls);
const owners = Object.create(null);
for (const n of names) owners[n] = [];
const needleOf = n => '.' + n;
for (const p of vueFiles) {
  const c = fs.readFileSync(p, 'utf8');
  const rel = p.replace(/\\/g, '/');
  for (const n of names) if (c.includes(needleOf(n))) owners[n].push(rel);
}

const rows = [];
for (const [n, c] of Object.entries(cls)) {
  const list = owners[n] || [];
  if (list.length !== 1) continue;
  const rel = list[0];
  const key = 'heartflow/project/frontend/' + rel;
  rows.push({ cls: n, count: c, file: rel, dirty: dirty.has(key) });
}
rows.sort((a, b) => b.count - a.count);

console.log('\n=== 归属唯一 + CLEAN（top 45）===');
let shown = 0;
for (const r of rows) {
  if (r.dirty) continue;
  console.log(String(r.count).padStart(3), r.cls.padEnd(22), '<=', r.file);
  if (++shown >= 45) break;
}
console.log('\n=== 归属唯一但 DIRTY（禁碰，top 20）===');
let d = 0;
for (const r of rows) {
  if (!r.dirty) continue;
  console.log(String(r.count).padStart(3), r.cls.padEnd(22), '<=', r.file);
  if (++d >= 20) break;
}
