// W2 第30批：accent-rgb 作文字色 α≥0.4 子集扫荡（滕拍板：α≤0.35 装饰性文本不动）
// 只改 `color: rgba(var(--accent-rgb), α)`，0.4 ≤ α < 0.85 → 0.85
// 不动 background/border-color；不动 α<0.4（装饰性极弱化，WCAG 可豁免，待逐案确认）
// 回滚：git checkout -- <文件>（改动未提交前 git 即备份）
const fs = require('fs');

const BASE = 'E:/Heartflow/heartflow/project/frontend/src/';
const targets = JSON.parse(fs.readFileSync('E:/Heartflow/heartflow/project/frontend/audit/_p30_targets.json', 'utf8'));

const RE = /(color:\s*rgba\(\s*var\(--accent-rgb\)\s*,\s*)(0?\.\d+|1(?:\.0+)?)(\s*\))/g;

const changed = [];
let totalHits = 0;
for (const [rel, expect] of targets.files) {
  const f = BASE + rel;
  if (!fs.existsSync(f)) { console.log(`!! 不存在: ${rel}`); continue; }
  const before = fs.readFileSync(f, 'utf8');
  let n = 0;
  const after = before.replace(RE, (m, head, alpha, tail) => {
    const a = parseFloat(alpha);
    if (a < 0.4 || a >= 0.85) return m;   // 装饰性 α<0.4 / 已达标，不动
    n++;
    return head + '0.85' + tail;
  });
  if (n === 0) continue;
  if (n !== expect) console.log(`   (注意) ${rel}: 实改 ${n} ≠ 预期 ${expect}`);
  fs.writeFileSync(f, after, 'utf8');
  changed.push(rel);
  totalHits += n;
}
console.log(`\n合计: ${changed.length} 个文件 / ${totalHits} 处 α→0.85`);
fs.writeFileSync(
  'E:/Heartflow/heartflow/project/frontend/audit/_p30_changed.json',
  JSON.stringify(changed, null, 2), 'utf8'
);
console.log('改动文件清单已写 audit/_p30_changed.json（回滚用）');
