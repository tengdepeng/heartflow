// W2 第30批(补)：accent-text-rgb 作文字色 α≥0.4 子集扫荡
// 第29批只扫了 7 个文件的 accent-text-rgb，其余未动；与第30批的 accent-rgb 是
// 同一问题（两令牌同值），必须两通道都扫才不留尾巴。
const fs = require('fs');
const BASE = 'E:/Heartflow/heartflow/project/frontend/src/';
const targets = JSON.parse(fs.readFileSync('E:/Heartflow/heartflow/project/frontend/audit/_p30b_targets.json', 'utf8'));

const RE = /(color:\s*rgba\(\s*var\(--accent-text-rgb\)\s*,\s*)(0?\.\d+|1(?:\.0+)?)(\s*\))/g;
const changed = [];
let total = 0;
for (const [rel, expect] of targets.files) {
  const f = BASE + rel;
  if (!fs.existsSync(f)) { console.log(`!! 不存在: ${rel}`); continue; }
  const before = fs.readFileSync(f, 'utf8');
  let n = 0;
  const after = before.replace(RE, (m, head, alpha, tail) => {
    const a = parseFloat(alpha);
    if (a < 0.4 || a >= 0.85) return m;
    n++;
    return head + '0.85' + tail;
  });
  if (n === 0) continue;
  if (n !== expect) console.log(`   (注意) ${rel}: 实改 ${n} ≠ 预期 ${expect}`);
  fs.writeFileSync(f, after, 'utf8');
  changed.push(rel);
  total += n;
}
console.log(`\n合计: ${changed.length} 个文件 / ${total} 处 accent-text-rgb α→0.85`);
const prev = JSON.parse(fs.readFileSync('E:/Heartflow/heartflow/project/frontend/audit/_p30_changed.json', 'utf8'));
const merged = [...new Set([...prev, ...changed])];
fs.writeFileSync('E:/Heartflow/heartflow/project/frontend/audit/_p30_changed.json', JSON.stringify(merged, null, 2), 'utf8');
console.log(`第30批累计改动文件: ${merged.length}（已合并写入 _p30_changed.json）`);
