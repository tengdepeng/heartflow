// 把 _probe_tcp.mjs 泛化成通用多路由靶向探针 _probe_route.mjs
// 用法：PROBE_ROUTES="math-hall:/math-hall" OUT_PREFIX=_mh CLS_PREFIX=mh- node audit/_probe_route.mjs
// 输出：audit/${OUT_PREFIX}_deep.json / _light.json（key = 路由名）
const fs = require('fs');
const P = 'E:/Heartflow/heartflow/project/frontend/audit/_probe_tcp.mjs';
const OUT = 'E:/Heartflow/heartflow/project/frontend/audit/_probe_route.mjs';
let t = fs.readFileSync(P, 'utf8');

// ① 路由参数化
const reRoutes = /const ROUTES = \[\['body-wisdom', '\/body-wisdom'\]\]/;
if (!reRoutes.test(t)) { console.error('ROUTES 行未匹配'); process.exit(1); }
t = t.replace(reRoutes,
  "const ROUTES = (process.env.PROBE_ROUTES || 'body-wisdom:/body-wisdom')\n" +
  "  .split(',').map((s) => { const [n, p] = s.split(':'); return [n, p || '/' + n]; })"
);

// ② 从 runRoute 起整体替换为多路由版本
const cut = t.indexOf('async function runRoute(mode) {');
if (cut < 0) { console.error('runRoute 未找到'); process.exit(1); }
const head = t.slice(0, cut);

const TAIL = `async function runRoute(mode, [name, path]) {
  const ctx = await newCtx()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + path, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  let how = 'deep(default)'
  if (mode === 'light') { how = await page.evaluate(TO_LIGHT); await sleep(1200) }
  const data = await page.evaluate(PROBE)
  await ctx.close()
  return { data, how }
}

const deep = new Map()
const light = new Map()
for (const r of ROUTES) {
  deep.set(r[0], (await runRoute('deep', r)).data)
  light.set(r[0], (await runRoute('light', r)).data)
}

const PREFIX = process.env.OUT_PREFIX || '_route'
fs.writeFileSync(\`audit/\${PREFIX}_deep.json\`, JSON.stringify(Object.fromEntries(deep), null, 2))
fs.writeFileSync(\`audit/\${PREFIX}_light.json\`, JSON.stringify(Object.fromEntries(light), null, 2))

const PFX = process.env.CLS_PREFIX || ''
for (const mode of ['deep', 'light']) {
  const m = mode === 'deep' ? deep : light
  let tot = 0
  for (const [name, arr] of m) {
    const f = arr.filter((x) => x.wcagFail && (!PFX || (x.cls || '').startsWith(PFX)))
    tot += f.length
    console.log(\`\\n=== \${mode.toUpperCase()} [\${name}] \${PFX ? 'cls ' + PFX + ' ' : ''}WCAG failures: \${f.length} (总元素 \${arr.length}) ===\`)
    for (const x of f.slice(0, 30)) console.log(\`  \${x.cls.padEnd(24)} ratio=\${x.ratio} need=\${x.need} fs=\${x.fontSize} color=\${x.color} bg=\${x.bgColor}\`)
  }
  console.log(\`--- \${mode} 合计 \${tot} ---\`)
}
await browser.close()
`;

fs.writeFileSync(OUT, head + TAIL, 'utf8');
console.log('已生成:', OUT);
