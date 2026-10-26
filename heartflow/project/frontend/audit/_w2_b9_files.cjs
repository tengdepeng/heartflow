const fs = require('fs'), path = require('path'), cp = require('child_process');

// 收集失败 cls -> {deep:count, light:count, 样例}
const info = Object.create(null);
for (const [f, key] of [['_w2_b8_deep_v5.json', 'deep'], ['_w2_b8_light_v5.json', 'light']]) {
  const D = JSON.parse(fs.readFileSync('audit/' + f, 'utf8'));
  for (const [r, items] of Object.entries(D))
    for (const it of items) {
      if (!it.wcagFail) continue;
      const e = info[it.cls] || (info[it.cls] = { deep: 0, light: 0, sample: null });
      e[key]++;
      if (!e.sample) e.sample = { r, ratio: it.ratio, need: it.need, op: it.opTotal, fs: it.fontSize, color: it.color, bg: it.bgColor };
    }
}

const dirty = new Set(
  cp.execFileSync('git', ['-C', 'E:/Heartflow', 'status', '--short']).toString()
    .split('\n').filter(Boolean)
    .map(l => l.slice(3).trim().replace(/^"|"$/g, '').replace(/\\/g, '/'))
);

const root = 'src';
const vueFiles = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '__tests__') walk(p); }
    else if (e.name.endsWith('.vue')) vueFiles.push(p);
  }
})(root);

const names = Object.keys(info);
const owners = Object.create(null);
for (const n of names) owners[n] = [];
for (const p of vueFiles) {
  const c = fs.readFileSync(p, 'utf8');
  const rel = p.replace(/\\/g, '/');
  for (const n of names) if (c.includes('.' + n)) owners[n].push(rel);
}

// 文件 -> [{cls, deep, light, sample}]
const byFile = Object.create(null);
for (const [n, e] of Object.entries(info)) {
  const list = owners[n] || [];
  if (list.length !== 1) continue;
  const rel = list[0];
  if (dirty.has('heartflow/project/frontend/' + rel)) continue;
  (byFile[rel] || (byFile[rel] = [])).push({ cls: n, ...e });
}

const rows = Object.entries(byFile)
  .map(([f, list]) => ({ f, n: list.reduce((s, x) => s + x.deep + x.light, 0), list }))
  .sort((a, b) => b.n - a.n);

const only = process.argv[2];
console.log('=== CLEAN 文件（按失败数降序，top 25）===');
for (const r of rows.slice(0, 25)) {
  console.log(`\n[${r.n}] ${r.f}`);
  for (const c of r.list) {
    console.log(`    ${c.cls.padEnd(24)} deep=${c.deep} light=${c.light} ratio=${c.sample.ratio} need=${c.sample.need} op=${c.sample.op} fs=${c.sample.fs} ${c.sample.color} on ${c.sample.bg}`);
  }
}
