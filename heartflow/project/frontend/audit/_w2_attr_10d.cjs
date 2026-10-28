// W2 第十批-D（提亮批）候选清单 + 修复方案生成器（只读分析，不改码）。
// 输入：ui_probe_light_v5_post10c.json（post-10C 浅底实测，980 失败）+ post10c_scope + 源文件扫描
// 筛选：lumOf(bgColor) < 0.6 的失败项 = 深底深字 / 中灰底深字（10-D 范畴）
// 归因：复用 _w2_attr3 方法论（单定义→采纳；多定义+scope→消歧；否则跳过不猜）
// 输出：_w2_attr_10d.json（机读）+ _w2_worklist_10D.md（人工工作单）
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const ROOT = 'E:/Heartflow/heartflow/project/frontend'
const SRCDIR = ROOT + '/src'
const d = require('./ui_probe_light_v5_post10c.json')
const scopeMap = require('./ui_probe_light_v5_post10c_scope.json')

// ---- 真正内容脏文件集（仅用于标记，不排除）：以「git diff HEAD -- <f> 内容增删行 > 0」为准，
//      排除 autocrlf 换行符归一化产生的假脏（git status / --name-only 在 autocrlf 下会误报）。----
//      优先读预计算清单 /tmp/realdirty.txt；否则现场用 name-only 全量遍历内容判定。
let realDirtyPaths = []
try { realDirtyPaths = fs.readFileSync('/tmp/realdirty.txt', 'utf8').split('\n').filter(Boolean).map(s => s.trim()) } catch (e) {}
if (!realDirtyPaths.length) {
  const names = execSync('git diff --name-only HEAD', { cwd: 'E:/Heartflow' }).toString().split('\n').filter(Boolean).map(l => l.trim())
  for (const f of names) {
    const c = execSync('git diff HEAD -- "' + f + '"', { cwd: 'E:/Heartflow' }).toString().split('\n').filter(x => /^[+-][^+-]/.test(x)).length
    if (c > 0) realDirtyPaths.push(f)
  }
}
const status = realDirtyPaths
const dirty = new Set(status.map(f => f.replace('heartflow/project/frontend/src/', '')).filter(Boolean).map(p => p.replace(/\\/g, '/')))

// ---- 亮度工具 ----
const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
const lumArr = a => 0.2126 * lin(a[0]) + 0.7152 * lin(a[1]) + 0.0722 * lin(a[2])
const lumOf = s => { const m = String(s).match(/(\d+)\D+(\d+)\D+(\d+)/); return m ? lumArr([+m[1], +m[2], +m[3]]) : null }
const parseRGBA = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 } }

// 在 base 与 tgt 之间按 t 混合（0-255）
const mix = (b, t, tgt) => [b[0] + (tgt[0] - b[0]) * t, b[1] + (tgt[1] - b[1]) * t, b[2] + (tgt[2] - b[2]) * t]

// 给定底色 bg / 文字基色 base / alpha / 目标 need，给出建议色与方向
// 方向判定以「白字能否达标」为准：whiteRatio=(1+0.05)/(Lbg+0.05)；≥need 才可提亮，否则必须加深/提 alpha
function suggest(base, alpha, bgRGB, need) {
  const Lbg = lumArr(bgRGB), Lraw = lumArr(base)
  const target = need + 0.5 // 安全余量
  const whiteRatio = (1.0 + 0.05) / (Lbg + 0.05) // 文字全白时能达到的最大对比度
  if (whiteRatio >= need) {
    // 底色够暗 ⇒ 提亮文字（向白）即可达标
    const Lt = Math.min(1, target * (Lbg + 0.05) - 0.05)
    const tgt = [255, 255, 255]; let lo = 0, hi = 1, best = 1
    for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; const L = lumArr(mix(base, t, tgt)); if (L >= Lt) { best = t; hi = t } else lo = t }
    const c = mix(base, best, tgt).map(Math.round)
    return { val: `rgb(${c[0]}, ${c[1]}, ${c[2]})`, dir: 'light', Lt: +Lt.toFixed(3) }
  }
  // 底色不够暗（白字也不达标）→ 必须加深 / 提 alpha
  if (alpha < 1 && Lraw < Lbg) {
    const LtTarget = (Lbg + 0.05) / target - 0.05
    let a = (LtTarget - Lbg) / (Lraw - Lbg) // a*Lraw+(1-a)*Lbg = LtTarget
    a = Math.min(1, Math.max(0.01, a * 1.08))
    return { val: `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${a.toFixed(2)})`, dir: 'darken(raise alpha)', Lt: +LtTarget.toFixed(3) }
  }
  const Lt = (Lbg + 0.05) / target - 0.05
  const tgt = [0, 0, 0]; let lo = 0, hi = 1, best = 0
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; const L = lumArr(mix(base, t, tgt)); if (L <= Lt) { best = t; hi = t } else lo = t }
  const c = mix(base, best, tgt).map(Math.round)
  return { val: `rgb(${c[0]}, ${c[1]}, ${c[2]})`, dir: 'dark', Lt: +Lt.toFixed(3) }
}

// ---- 收集 10-D 候选类 ----
const generic = new Set(['span', 'p', 'small', 'h3', 'div', 'i', 'b', 'strong', 'em', 'a'])
const clsSet = new Set()
const cand = [] // {route, cls, color, bgColor, ratio, need, text, opSelf, opTotal, isGlyph}
for (const r of Object.keys(d)) for (const x of d[r]) {
  if (!x.wcagFail || !x.cls || generic.has(x.cls)) continue
  const Lbg = lumOf(x.bgColor)
  if (Lbg === null || Lbg >= 0.6) continue // 非 10-D（浅底浅字属 10-C 已处理或其它）
  clsSet.add(x.cls)
  cand.push({ route: r, cls: x.cls, color: x.color, bgColor: x.bgColor, ratio: x.ratio, need: x.need, text: x.text, opSelf: x.opSelf, opTotal: x.opTotal, isGlyph: x.isGlyph })
}

// ---- 单遍扫描 .vue/.css 抽 .cls 定义文件 ----
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name).replace(/\\/g, '/')
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}
const files = walk(SRCDIR)
const defFiles = {}
for (const f of files) {
  let txt = ''
  try { txt = fs.readFileSync(f, 'utf8') } catch (e) { continue }
  const seen = new Set(); const re = /\.([A-Za-z_][A-Za-z0-9_-]*)/g; let m
  while ((m = re.exec(txt))) { const c = m[1]; if (!clsSet.has(c) || seen.has(c)) continue; seen.add(c); (defFiles[c] = defFiles[c] || []).push(f.replace(SRCDIR + '/', '').replace(/\\/g, '/')) }
}

// ---- 归因 + 方案 ----
const fileMap = {} // relFile -> [records]
let unattributed = 0, skippedGlyph = 0, dirtyCount = 0, cleanCount = 0
const relOf = abs => abs.replace(SRCDIR + '/', '').replace(/\\/g, '/')
for (const x of cand) {
  if (x.isGlyph) { skippedGlyph++; continue } // emoji 字形，非 color 对比度问题
  const defs = defFiles[x.cls] || []
  let file
  if (!defs.length) { unattributed++; continue }
  else if (defs.length === 1) file = defs[0]
  else {
    const cand2 = [...new Set((x.route && scopeMap[x.route] ? Object.keys(scopeMap[x.route]).filter(s => scopeMap[x.route][s] && defs.includes(relOf(scopeMap[x.route][s]))) : []).map(s => relOf(scopeMap[x.route][s])))]
    file = cand2[0] || null
    if (!file) { unattributed++; continue }
  }
  const bg = parseRGBA(x.bgColor); const tx = parseRGBA(x.color)
  if (!bg || !tx) { unattributed++; continue }
  const sg = suggest(tx.rgb, tx.a, bg.rgb, x.need)
  const rec = { route: x.route, cls: x.cls, color: x.color, bgColor: x.bgColor, ratio: x.ratio, need: x.need, bgLum: +lumOf(x.bgColor).toFixed(3), suggestDir: sg.dir, suggestVal: sg.val, suggestLt: sg.Lt, text: x.text, isDirty: dirty.has(file) }
  if (rec.isDirty) dirtyCount++; else cleanCount++
  ;(fileMap[file] = fileMap[file] || []).push(rec)
}

const list = Object.keys(fileMap).sort((a, b) => fileMap[b].length - fileMap[a].length)
let total = 0; const dirCount = { light: 0, dark: 0, 'darken(raise alpha)': 0 }
for (const f of list) for (const r of fileMap[f]) total++ , (dirCount[r.suggestDir] = (dirCount[r.suggestDir] || 0) + 1)

// ---- 机读 JSON ----
fs.writeFileSync(ROOT + '/audit/_w2_attr_10d.json', JSON.stringify(fileMap, null, 2))

// ---- 工作单 Markdown ----
const nl = '\n'
let md = '# W2 第十批-D（提亮批）候选清单 + 修复方案' + nl + nl
md += '> 生成自 `ui_probe_light_v5_post10c.json`（post-10C 浅底实测，全量 980 失败）。' + nl
md += '> 筛选条件：失败项有效底色亮度 `lum(bgColor) < 0.6` = 深底深字 / 中灰底深字，共 **' + total + '** 元素（10-C 未触碰）。' + nl
md += '> 其中：可归因干净文件 **' + cleanCount + '** / 并发脏文件（标 ⚠️，暂不改）**' + dirtyCount + '** / 无法归因（跳过）**' + unattributed + '** / 非 color 字形 **' + skippedGlyph + '** 已排除。' + nl + nl
md += '> **修复方向分布**：提亮文字（深底）**' + (dirCount['light'] || 0) + '** / 加深文字（中灰底）**' + (dirCount['dark'] || 0) + '** / 提高 alpha（中灰底稀释字）**' + (dirCount['darken(raise alpha)'] || 0) + '**。`' + nl + nl
md += '## 通用规则（10-D 与 10-C 同构，深底仍逐字节不变）' + nl + nl
md += '1. 修法：`color: var(--w2-<类名>-fg, <原色>);` + `[data-bg="light"] .<类名> { --w2-<类名>-fg: <本单建议色>; }`。' + nl
md += '2. fallback = 原色 ⇒ **深底渲染逐字节不变**（值守恒铁律保留）。仅浅底经 `[data-bg="light"]` 后代选择器调整文字。' + nl
md += '3. 若元素底色在两主题均为深色（硬编码 chip），浅底提亮后深底仍用原暗字——属预期；深底该处若原已临界，归深底审计线，不在本批范围。' + nl
md += '4. 浅底覆写必须用后代选择器 `[data-bg="light"] .cls`（裸选择器编译成 `[data-v-xxx]` 永不匹配）。' + nl
md += '5. 不碰全局令牌（`--bg-surface` 等 deriveVars 翻转令牌勿动）、不碰 `:root`、不碰并发脏文件（⚠️ 标记者）。' + nl
md += '6. 改完自查：`grep -n "data-bg=\\"light\\"" <file>` 应见新增覆写块；并提交前 `git diff --stat` 确认只含本单文件。' + nl
md += '7. 不要 git add / commit，统一由主理人收口。' + nl + nl
md += '> 建议色由脚本按「目标比 need+0.5 余量、保持色相」算得，仅供起手；落地前请在真机探针复核 `ratio≥need`。' + nl + nl

for (const f of list) {
  const recs = fileMap[f]
  // 按类聚合：每类一行
  const byCls = {}
  for (const r of recs) {
    const a = byCls[r.cls] || (byCls[r.cls] = { count: 0, routes: new Set(), sample: null, dirty: false })
    a.count++; a.routes.add(r.route); a.dirty = a.dirty || r.isDirty; if (!a.sample) a.sample = r
  }
  const clsKeys = Object.keys(byCls).sort()
  md += '## ' + f + (recs[0].isDirty ? '   ⚠️（并发脏文件，暂不改）' : '') + '   （' + recs.length + ' 实例 / ' + clsKeys.length + ' 类）' + nl + nl
  md += '| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |' + nl
  md += '|---|---|---|---|---|---|---|---|' + nl
  for (const c of clsKeys) {
    const a = byCls[c]; const r = a.sample
    const routes = a.routes.size >= 19 ? '全部 19 路由' : [...a.routes].join(', ')
    md += '| `' + '.' + c + '` | ' + a.count + ' | ' + routes + ' | `' + r.color + '` | `' + r.bgColor + '` (' + r.bgLum + ') | ' + r.ratio + '/' + r.need + ' | ' + r.suggestDir + ' | `' + r.suggestVal + '` |' + nl
  }
  md += nl
}
fs.writeFileSync(ROOT + '/audit/_w2_worklist_10D.md', md)
console.log('=== 10-D 候选分析完成 ===')
console.log('总 10-D 元素:', total, '| 干净', cleanCount, '| 脏', dirtyCount, '| 未归因', unattributed, '| 字形', skippedGlyph)
console.log('方向:', JSON.stringify(dirCount))
console.log('涉及文件数:', list.length)
console.log('Top 文件:')
for (const f of list.slice(0, 12)) console.log('  ', fileMap[f].length, f, fileMap[f][0].isDirty ? '(dirty)' : '')
console.log('\nwrote _w2_attr_10d.json + _w2_worklist_10D.md')
