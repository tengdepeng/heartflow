/**
 * FULL 总盘元素级 diff：post21 基线 vs post26 当前
 * 目的：① 刷新绝对总盘 ② 确认 22~26 批零退化（新增失败 = 退化嫌疑）
 * 降噪：主维度用 route|cls 计数；元素级 route|cls|text 仅辅助定位。
 * 注意：post21→post26 之间含**并发线程批次**（其 26/27/28/29），
 *       故「消除」不全是本线贡献，「新增」需逐个归因排除并发。
 */
import fs from 'node:fs';

const load = (f) => JSON.parse(fs.readFileSync('audit/' + f));

function collect(j) {
  const byCls = new Map();   // cls -> count
  const byRoute = new Map(); // route -> count
  const elems = new Set();   // route|cls|text
  for (const [route, arr] of Object.entries(j || {})) {
    for (const e of arr || []) {
      if (!e.wcagFail) continue;
      const cls = e.cls || '(no-cls)';
      byCls.set(cls, (byCls.get(cls) || 0) + 1);
      byRoute.set(route, (byRoute.get(route) || 0) + 1);
      elems.add(route + '|' + cls + '|' + String(e.text || '').slice(0, 40));
    }
  }
  return { byCls, byRoute, elems };
}

function total(m) {
  let s = 0;
  for (const v of m.byCls.values()) s += v;
  return s;
}

for (const [mode, before, after] of [
  ['DEEP ', 'ui_probe_deep_v5_full_post21.json', 'ui_probe_deep_v5_full_post26.json'],
  ['LIGHT', 'ui_probe_light_v5_full_post21.json', 'ui_probe_light_v5_full_post26.json'],
]) {
  const B = collect(load(before));
  const A = collect(load(after));
  const tb = total(B), ta = total(A);
  console.log(`\n===== ${mode}  总盘 ${tb} → ${ta}   (Δ ${ta - tb}) =====`);

  // 按 cls 的 Δ
  const clsDelta = [];
  const allCls = new Set([...B.byCls.keys(), ...A.byCls.keys()]);
  for (const c of allCls) {
    const d = (A.byCls.get(c) || 0) - (B.byCls.get(c) || 0);
    if (d !== 0) clsDelta.push([c, d, B.byCls.get(c) || 0, A.byCls.get(c) || 0]);
  }
  clsDelta.sort((x, y) => y[1] - x[1]);

  const worse = clsDelta.filter(([, d]) => d > 0);
  const better = clsDelta.filter(([, d]) => d < 0);
  console.log(`  恶化的类 ${worse.length} 个（合计 +${worse.reduce((a, [, d]) => a + d, 0)}）｜改善的类 ${better.length} 个（合计 ${better.reduce((a, [, d]) => a + d, 0)}）`);

  console.log('\n  --- 恶化 TOP15（退化嫌疑，需归因）---');
  for (const [c, d, b, a] of worse.slice(0, 15)) console.log(`    +${String(d).padStart(4)}  ${c.padEnd(24)} ${b} → ${a}`);

  console.log('\n  --- 改善 TOP15 ---');
  for (const [c, d, b, a] of better.slice(0, 15)) console.log(`    ${String(d).padStart(5)}  ${c.padEnd(24)} ${b} → ${a}`);

  // 元素级新增（更严格）+ 路由分布（判定是否与本线相关）
  const added = [...A.elems].filter((k) => !B.elems.has(k));
  console.log(`\n  元素级新增(route|cls|text) ${added.length} 条`);
  const addedByCls = new Map();
  const addedByRoute = new Map();
  for (const k of added) {
    const [route, cls] = k.split('|');
    addedByCls.set(cls, (addedByCls.get(cls) || 0) + 1);
    addedByRoute.set(route, (addedByRoute.get(route) || 0) + 1);
  }
  const topAdded = [...addedByCls.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  for (const [c, n] of topAdded) console.log(`      新增 ${String(n).padStart(3)}  ${c}`);
  const topRoutes = [...addedByRoute.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  console.log('      [新增按路由分布] ' + topRoutes.map(([r, n]) => `${r}:${n}`).join('  '));

  // body-wisdom 路由单独看
  const bwB = B.byRoute.get('body-wisdom') || 0;
  const bwA = A.byRoute.get('body-wisdom') || 0;
  console.log(`\n  [body-wisdom 路由] ${bwB} → ${bwA}  (Δ ${bwA - bwB})`);
}
