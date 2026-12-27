#!/usr/bin/env node
// ============================================================
// 宪法效果目标接线闸门（A2 反漂移 · 自研）
//
// 起因（2026-10-27 A2 接线清单审计）：
//   effect-consumer-map.test.ts 只验证「账本 ↔ 引擎集合相等」，
//   是**账本自证**——账本说 consumed:true，测试就说通过。它证不了
//   「真码里到底有没有这根线」。手工审计虽全绿，但会随提交漂移：
//   - 新增一个 isTargetActive('xxx') 却忘了登记进账本 → 无人知晓
//   - 某个 declared 目标后来接上了真实门控 → 标注过期却仍无人更新
//   - 某个 module-gate 目标的门控被重构删掉 → 账本仍声称已接线
//   本闸门把这三件事变成**每次提交必跑的硬失败**。
//
// 检查项（硬失败，exit 1）：
//   H1 孤儿门控：真码里 isTargetActive('X')，但 X 不在 EFFECT_CONSUMER_MAP
//      → 新增目标漏登记（宪法新增效果却没人审计）
//   H2 declared 反证：账本标 mechanism:'declared'（声称无运行时门控），
//      但真码里确实有 isTargetActive('X') → 标注过期，应改标并入 CONSUMED_TARGETS
//   H3 面板门控显式联动（L3 收口 · 2026-12-27）：PANEL_GATE_BINDINGS 登记的
//      「面板 → 条款 / EffectTarget → 门控原语」必须四方一致——
//        ① 面板文件存在；② runtime 原语真的出现在面板源码（剔注释后）；
//        ③ elastic target 已在 EFFECT_CONSUMER_MAP 且非 declared；
//        ④ kernel 只允许第 1/2 条内核条款且不得绑 EffectTarget。
//      防止「账本说面板受宪法门控、面板源码里其实没有这根线」。
//
// 检查项（基线豁免，新增即报错）：
//   B1 module-gate 零命中：声称「直接门控」却在真码里找不到
//      isTargetActive('X') / useEffect('X') → 门控被删/改名，接线丢失
//   B2 引擎注入零引用：composable / css-var / compliance-override 类目标，
//      在 engine/ + modules/constitution/ 里找不到该 target 字符串
//      → 引擎侧注入丢失（这类不走 isTargetActive，故单列校验）
//
// 关键实现：必须剔除**注释行**再匹配。
//   2026-10-27 踩坑：engine/constitution-effects.ts:843 的注释里写着
//   `// isTargetActive('sanctuary:enable') ...`，若不过滤注释，
//   sanctuary:enable 会被误判成「已接真实门控」，与它 declared 的语义相反。
//   故这里对每行先剥离 `//` 之后的内容再匹配。
//
// 扫描范围：src/**/*.{ts,vue}，排除 __tests__ / __probe__ / *.test.ts。
//   （测试里的 mock 调用不是真实接线，计入会掩盖真实缺口。）
//
// 用法：node scripts/gates/check-constitution-targets.mjs [--json] [--update-baseline]
// 退出码：0 = 通过；1 = 硬失败或出现新增未登记项
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'src')
const MAP_FILE = path.join(SRC, 'modules/constitution/effect-consumer-map.ts')
const ENGINE_DIRS = [path.join(SRC, 'engine'), path.join(SRC, 'modules/constitution')]
const BASELINE_FILE = path.join(ROOT, 'scripts/gates/constitution-targets-baseline.json')

const readIf = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '')

// ---------- 解析账本（每条记录是单行：{ target: 'x', ..., mechanism: 'y', ... }） ----------
const mapText = readIf(MAP_FILE)
const book = new Map() // target -> mechanism
for (const line of mapText.split('\n')) {
  const t = /target:\s*'([^']+)'/.exec(line)
  const m = /mechanism:\s*'([^']+)'/.exec(line)
  if (t && m) book.set(t[1], m[1])
}
if (book.size === 0) {
  console.error('✗ 解析 EFFECT_CONSUMER_MAP 失败（0 条），请检查正则或文件路径：' + path.relative(ROOT, MAP_FILE))
  process.exit(1)
}

// ---------- 收集源码文件 ----------
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__' || e.name === '__probe__') continue
      walk(p, out)
    } else if (/\.(ts|vue)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) {
      out.push(p)
    }
  }
  return out
}
const files = walk(SRC)

// ---------- 扫描真实门控命中（剔除注释） ----------
// 命中形态有两种，二者等价（useEffect 内部即 isTargetActive，见
// modules/constitution/use-effect.ts:46 `const active = ref(isTargetActive(target))`）：
//   1) isTargetActive('X')            直接运行时门控
//   2) useEffect('X')                 composable 包装，返回 { active, multiplier, ... }
// 只认第 1 种会漏掉真太阳时四形态（time:solar-* 走 useEffect），
// 2026-10-27 首跑即误报 3 条，故两种都算命中。
// hitByTarget: target -> [{file, line}]
const hitByTarget = new Map()
// orphanTargets: 真码里出现但账本没登记的 target -> locations
const orphans = new Map()

const callRe = /(?:isTargetActive|useEffect)\(\s*['"]([^'"]+)['"]/g
for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8')
  const lines = raw.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    // 剥离行注释（保留块注释近似：本闸门只关心行内 // 与 * 开头的续行）
    let code = lines[i]
    const slash = code.indexOf('//')
    if (slash >= 0) code = code.slice(0, slash)
    const trimmed = code.trim()
    if (trimmed.startsWith('*') || trimmed.startsWith('/*')) continue
    for (const m of code.matchAll(callRe)) {
      const t = m[1]
      const loc = `${path.relative(ROOT, f).replace(/\\/g, '/')}:${i + 1}`
      if (book.has(t)) {
        if (!hitByTarget.has(t)) hitByTarget.set(t, [])
        hitByTarget.get(t).push(loc)
      } else {
        if (!orphans.has(t)) orphans.set(t, [])
        orphans.get(t).push(loc)
      }
    }
  }
}

// ---------- 引擎侧引用（给非 module-gate / 非 declared 的目标做弱校验） ----------
const engineText = ENGINE_DIRS.map((d) => (fs.existsSync(d) ? walk(d).map((f) => fs.readFileSync(f, 'utf8')).join('\n') : '')).join('\n')
const engineRefCount = (t) => {
  let n = 0
  let idx = engineText.indexOf(t)
  while (idx >= 0) {
    n++
    idx = engineText.indexOf(t, idx + 1)
  }
  return n
}

const errors = []
const newIssues = []

// H1 孤儿门控
for (const [t, locs] of orphans) {
  errors.push(`[H1] 真码里有 isTargetActive('${t}') 但账本未登记 → 新增目标漏审计：${locs.slice(0, 3).join(', ')}`)
}

// H2 declared 反证
for (const [t, mech] of book) {
  if (mech === 'declared' && hitByTarget.has(t)) {
    errors.push(`[H2] 账本标 declared（声称无运行时门控），但真码已有真实门控 → 标注过期：${t} @ ${hitByTarget.get(t).slice(0, 3).join(', ')}`)
  }
}

// B1 / B2 基线豁免
const baseline = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) : { moduleGateWithoutHit: [], injectWithoutEngineRef: [] }
const allowedModuleGate = new Set(baseline.moduleGateWithoutHit || [])
const allowedInject = new Set(baseline.injectWithoutEngineRef || [])

const curModuleGateMiss = []
const curInjectMiss = []
for (const [t, mech] of book) {
  if (mech === 'module-gate' && !hitByTarget.has(t)) curModuleGateMiss.push(t)
  if (mech !== 'module-gate' && mech !== 'declared' && engineRefCount(t) === 0) curInjectMiss.push(t)
}
for (const t of curModuleGateMiss) if (!allowedModuleGate.has(t)) newIssues.push(`[B1] 标 module-gate 却真码零命 isTargetActive → 接线丢失：${t}`)
for (const t of curInjectMiss) if (!allowedInject.has(t)) newIssues.push(`[B2] 标 ${book.get(t)} 却在 engine/ 零引用 → 引擎注入丢失：${t}`)

// ---------- H3 面板门控显式联动（L3 收口） ----------
// 解析 modules/constitution/panel-gate.ts 的 PANEL_GATE_BINDINGS 对象块，
// 校验「面板 → 条款 / EffectTarget → 门控原语」四方一致。
const PANEL_GATE_FILE = path.join(SRC, 'modules/constitution/panel-gate.ts')
const pgText = readIf(PANEL_GATE_FILE)
const panelBindings = []
if (pgText) {
  const pgStart = pgText.indexOf('PANEL_GATE_BINDINGS')
  const pgBlock = pgStart >= 0 ? pgText.slice(pgStart) : ''
  const arrOpen = pgBlock.indexOf('[')
  const arrClose = pgBlock.indexOf('\n]', arrOpen)
  const pgArr = arrOpen >= 0 && arrClose > arrOpen ? pgBlock.slice(arrOpen, arrClose + 2) : ''
  const field = (body, key) => {
    const m = new RegExp(`${key}:\\s*(?:'([^']*)'|(\\d+))`).exec(body)
    if (!m) return undefined
    return m[1] !== undefined ? m[1] : Number(m[2])
  }
  for (const m of pgArr.matchAll(/\{([\s\S]*?)\}/g)) {
    panelBindings.push({
      panel: field(m[1], 'panel'),
      clause: field(m[1], 'clause'),
      mode: field(m[1], 'mode'),
      target: field(m[1], 'target'),
      runtime: field(m[1], 'runtime'),
    })
  }
  if (panelBindings.length === 0) {
    errors.push('[H3] 解析 panel-gate.ts 的 PANEL_GATE_BINDINGS 得 0 条（正则失配）')
  }
} else {
  errors.push('[H3] 缺少 modules/constitution/panel-gate.ts（面板门控绑定表）')
}
const stripLineComments = (txt) =>
  txt
    .split(/\r?\n/)
    .map((l) => {
      const i = l.indexOf('//')
      return i >= 0 ? l.slice(0, i) : l
    })
    .filter((l) => {
      const t = l.trim()
      return !t.startsWith('*') && !t.startsWith('/*')
    })
    .join('\n')
for (const b of panelBindings) {
  if (!b.panel || !b.mode || !b.runtime) {
    errors.push(`[H3] 绑定记录缺字段（panel/mode/runtime）：${JSON.stringify(b)}`)
    continue
  }
  const abs = path.join(SRC, b.panel)
  if (!fs.existsSync(abs)) {
    errors.push(`[H3] 登记面板不存在：${b.panel}`)
    continue
  }
  const code = stripLineComments(fs.readFileSync(abs, 'utf8'))
  const needles =
    b.runtime === 'usePanelGate'
      ? [`usePanelGate('${b.panel}')`]
      : b.runtime === 'useExternalAIConsent'
        ? ['useExternalAIConsent(']
        : [`${b.runtime}('${b.target || ''}')`]
  if (!needles.some((n) => code.includes(n))) {
    errors.push(`[H3] ${b.panel} 声称经 ${b.runtime} 门控，源码里找不到 ${needles[0]} → 面板消费未接线/已漂移`)
  }
  if (b.mode === 'kernel') {
    if (![1, 2].includes(b.clause)) {
      errors.push(`[H3] ${b.panel} kernel 绑定必须声明内核条款号 1/2，实际 ${b.clause}`)
    }
    if (b.target) {
      errors.push(`[H3] ${b.panel} kernel 绑定不得绑定 EffectTarget（实际 ${b.target}）`)
    }
  } else if (b.mode === 'elastic') {
    if (!b.target) {
      errors.push(`[H3] ${b.panel} elastic 绑定缺少 target`)
    } else if (!book.has(b.target)) {
      errors.push(`[H3] ${b.panel} 绑定的 target 未在 EFFECT_CONSUMER_MAP 登记：${b.target}`)
    } else if (book.get(b.target) === 'declared') {
      errors.push(`[H3] ${b.panel} 绑定的 target 在账本是 declared（无运行时门控）：${b.target}`)
    }
  } else {
    errors.push(`[H3] ${b.panel} mode 非法：${b.mode}`)
  }
}

const json = process.argv.includes('--json')
const ok = errors.length === 0 && newIssues.length === 0
const hits = [...hitByTarget.values()].reduce((a, b) => a + b.length, 0)

if (process.argv.includes('--update-baseline')) {
  const next = {
    $comment: '仅在人工确认「该目标确实无需该形态接线」后，手动运行 node scripts/gates/check-constitution-targets.mjs --update-baseline 更新。',
    moduleGateWithoutHit: curModuleGateMiss.sort().map((t) => ({ target: t, note: 'TODO：填写为何无 isTargetActive 直接门控' })),
    injectWithoutEngineRef: curInjectMiss.sort().map((t) => ({ target: t, note: 'TODO：填写为何 engine/ 无引用' })),
  }
  fs.writeFileSync(BASELINE_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8')
  console.log('基线已更新：' + path.relative(ROOT, BASELINE_FILE))
  process.exit(0)
}

if (json) {
  console.log(JSON.stringify({ book: book.size, scannedFiles: files.length, hits, errors, newIssues }, null, 2))
} else {
  console.log(`宪法目标接线闸门 · 账本 ${book.size} 条 · 面板门控 ${panelBindings.length} 条 · 扫描 ${files.length} 文件 · 真实门控命中 ${hits} 处`)
  for (const e of errors) console.log('  ✗ ' + e)
  for (const e of newIssues) console.log('  ✗ ' + e)
  if (ok) console.log('✓ 宪法目标接线无漂移')
}

process.exit(ok ? 0 : 1)
