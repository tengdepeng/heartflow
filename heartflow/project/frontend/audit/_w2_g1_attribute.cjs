// 源文件驱动的失败归因：把探针失败项按「类名在该文件的 CSS 规则里出现过」归到文件，
// 补齐工作单只列具名类（漏掉 span/em/li/small 等裸标签选择器）的情况。
const fs = require('fs')
const path = require('path')
const SRC = path.join(__dirname, '../src')

const FILES = [
  'views/PluginMarket.vue', 'views/TimeCorridorView.vue', 'components/TimeLogPanel.vue',
  'components/ObservationPlanPanel.vue', 'components/AlmanacGlossaryPanel.vue', 'components/SyncCenterPanel.vue',
  'components/AdvisorRestraintPanel.vue', 'components/OutputSnapshotsPanel.vue', 'components/LettersPanel.vue',
  'components/EmptyState.vue', 'views/Study.vue', 'components/FastingPanel.vue', 'components/FeynmanPanel.vue',
  'components/DeskSpaces.vue', 'components/CoordinatorSettingsPanel.vue', 'components/BaselinePanel.vue',
  'components/MindMapPanel.vue', 'components/CalendarExportPanel.vue', 'components/TimeCorridor.vue',
  'components/BreathOverlay.vue', 'components/HydrationPanel.vue', 'components/ReadingSrsPanel.vue',
]

// 抽取每个文件的 <style> 块 + 该文件模板里用到的 class 名
function styleBlockOf(file) {
  const src = fs.readFileSync(path.join(SRC, file), 'utf8')
  const i = src.lastIndexOf('<style')
  const j = src.indexOf('</style>', i)
  return src.slice(i, j)
}
function classesInStyle(file) {
  const css = styleBlockOf(file)
  const set = new Set()
  const re = /\.(-?[_a-zA-Z][\w-]*)/g
  let m
  while ((m = re.exec(css))) set.add(m[1])
  return set
}
function bareTagsInStyle(file) {
  const css = styleBlockOf(file)
  const set = new Set()
  const re = /(^|[\s,>+~])(span|em|li|small|h3|p|div|label|button|strong|a)\s*\{/g
  let m
  while ((m = re.exec(css))) set.add(m[2])
  return set
}

const probe = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui_probe_light_v5_scoped.json'), 'utf8'))
const scopeMap = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui_probe_light_v5_scoped_scope.json'), 'utf8'))

const fileClasses = {}, fileTags = {}
for (const f of FILES) { fileClasses[f] = classesInStyle(f); fileTags[f] = bareTagsInStyle(f) }

// 汇总所有路由的失败项（wcagFail）
const fails = []
for (const route of Object.keys(probe)) for (const e of probe[route]) if (e.wcagFail) fails.push({ route, ...e })

// 归属：① scope 精确命中 ② 类名在该文件 style 中定义 ③ 裸标签在该文件 style 中定义
const out = {}
const ambiguous = []
for (const e of fails) {
  const map = scopeMap[e.route] || {}
  const byScope = (e.scopes || []).map(s => map[s]).filter(Boolean).map(f => f.split('/').pop())
  const byName = FILES.filter(f => fileClasses[f].has(e.cls))
  const byTag = FILES.filter(f => fileTags[f].has(e.cls))
  let owner = null, how = null
  if (byName.length === 1) { owner = byName[0]; how = 'class-in-style' }
  else if (byName.length > 1) { owner = byName[0]; how = 'class-multi:' + byName.join('|') }
  else if (byTag.length === 1) { owner = byTag[0]; how = 'bare-tag' }
  else if (byTag.length > 1) { owner = byTag[0]; how = 'tag-multi:' + byTag.join('|') }
  if (!owner) { ambiguous.push({ ...e, byScope: byScope.join('|') }); continue }
  const k = owner + ' :: ' + e.cls
  if (!out[k]) out[k] = { owner, cls: e.cls, how, n: 0, cols: new Map(), needs: new Set(), bgs: new Map(), routes: new Set(), ops: new Set(), glyph: e.isGlyph }
  const o = out[k]
  o.n++
  o.cols.set(e.color, (o.cols.get(e.color) || 0) + 1)
  o.bgs.set(e.bgColor, (o.bgs.get(e.bgColor) || 0) + 1)
  o.needs.add(e.need); o.routes.add(e.route); o.ops.add(e.opSelf)
}

let total = 0
for (const [k, v] of Object.entries(out).sort()) {
  total += v.n
  console.log(`${v.owner.padEnd(38)} ${v.cls.padEnd(18)} x${String(v.n).padStart(3)} [${v.how}] need=${[...v.needs].join('/')} op=${[...v.ops].join('/')} glyph=${v.glyph} routes=${[...v.routes].join(',')}`)
  console.log(`      col=${[...v.cols.keys()].join(' | ')}`)
  console.log(`      bg =${[...v.bgs.keys()].join(' | ')}`)
}
console.log('\n=== 同文件归因合计失败元素 =', total, '（总失败', fails.length, '） ===')
console.log('\n=== 无法归属到这 21 个文件的失败项（其他文件/共享 css）===')
const byOther = {}
for (const a of ambiguous) {
  const k = a.cls + ' | scope=' + a.byScope
  byOther[k] = (byOther[k] || 0) + 1
}
for (const [k, n] of Object.entries(byOther).sort((x, y) => y[1] - x[1])) console.log(`  ${k}  x${n}`)
