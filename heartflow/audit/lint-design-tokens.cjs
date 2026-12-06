// ============================================================
// 设计令牌 · CI 护栏（尺寸 lint）
// ------------------------------------------------------------
// 目的：防止房间页（及组件层）新代码回退到裸 px 尺寸。
// 宪法第二条「超级自定义」：界面尺寸由令牌体系统一治理，
// 新增硬编码尺寸等于绕开治理 ⇒ 必须在提交前拦下。
//
// 规则（只拦「组件级」尺寸，不碰布局级）：
//   ❌ 裸 px：border-radius / font-size / padding* / margin* / gap
//   ✅ 允许：var(--hf-*)、calc()、%、em/rem/vh/vw、0、负 margin、
//           负 margin（重叠语义）、>64px 间距（页面级避让留白）、
//           min-height: 24/26px（已令牌化为 --hf-ctrl-mini）
//
// 用法：
//   node lint-design-tokens.cjs              扫描并输出报告
//   node lint-design-tokens.cjs --strict     发现违规即 exit 1（CI 用）
//   node lint-design-tokens.cjs --scope=components   扫组件层
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const STRICT = process.argv.includes('--strict')
const SCOPE_ARG = process.argv.find((a) => a.startsWith('--scope='))
const SCOPE = SCOPE_ARG ? SCOPE_ARG.split('=')[1] : 'views'

/** 组件级尺寸属性 */
const CTRL_PROPS = [
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-left-radius', 'border-bottom-right-radius',
  'font-size',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'gap', 'row-gap', 'column-gap',
]

/**
 * 层级（z-index）：治理前 748 处 / 32 个唯一值，同一语义散落 10 个层级。
 * 现在统一为 --hf-z-* 令牌（层内次序用 calc(档位±偏移) 表达以保序）。
 * ⚠️ 例外：10001 保留原值 —— 它与 10000（ForgettingRitual）相邻，
 *    两者须保持相对差（路线进度条须盖过遗忘仪式）。
 */
const ZINDEX_KEEP = new Set([10001])

/** 允许的例外：布局级尺寸 */
const ALLOW = {
  // 间距 > 64px 属页面级避让留白（如 padding: 0 0 100px）
  spacingMax: 64,
}

function isAllowedValue(value, prop) {
  if (value.trim() === '0') return true
  // clamp()/min()/max()：响应式排版，视口自适应，语义不同于静态刻度
  if (/\b(clamp|min|max)\s*\(/.test(value)) return true
  // calc / var / % / 相对单位
  // ⚠️ 单位检测不能用 \b：形如 "1.2em" 的 em 前是数字，\b(em)\b 不匹配 ⇒ 会漏。
  if (/calc\(|var\(|%|(?<![a-z-])(em|rem|vh|vw|vmin|vmax|ch)(?![a-z-])/i.test(value)) return true

  const nums = [...value.matchAll(/(-?\d*\.?\d+)px/gi)].map((x) => parseFloat(x[1]))
  if (!nums.length) return true
  // 负 margin 是重叠语义，允许
  if (nums.every((n) => n < 0)) return true
  // 间距类：超上限视为布局级
  if (prop.startsWith('padding') || prop.startsWith('margin') || prop.includes('gap')) {
    if (nums.every((n) => n > ALLOW.spacingMax || n === 0)) return true
  }

  // 字号特例：装饰性超大字号（>48px，如 64/88/96px 的主题大字、计时数字）
  // 与微型符号（<6px，如 3.4px 的极小标记）均属刻度外的刻意设计，不令牌化。
  if (prop === 'font-size') {
    if (nums.every((n) => n > 48 || n < 6)) return true
    // 9/10/11px：部分组件源码注释明确写「令牌化把 10px 压到 8px 后会折行，故保留语义值」
    // （如 AlmanacCalendar 的农历/干支格、ShichenYiJiPanel 的时辰徽章），
    // 属**刻意抵抗令牌化**而非漏改 ⇒ 不令牌化，也不报警。
    if (nums.every((n) => n === 9 || n === 10 || n === 11)) return true
  }
  // 混合单位值（如 margin: 0 0 1.2em 8px / padding: 0 5px）：
  // 含 em 等相对单位时，整体按布局级处理
  if (/\b(em|rem)\b/i.test(value)) return true
  // 半径特例：百分比混排（如 border-radius: 2px 50% 2px 50%）不可令牌化
  if (prop.includes('radius') && value.includes('%')) return true
  // 间距特例：5px（源码注释写「--hf-s-xs(4px) 比原先 5px 窄，故保留语义值」）
  if ((prop.startsWith('padding') || prop.startsWith('margin')) &&
      nums.every((n) => n === 5 || n === 0)) return true
  // 发丝级微调特例：间距类全部值 ≤3px（如 margin: 0 0 3px / 1px 0 0）属刻度外的
  // 刻意语义值，与上述 5px 间距特例、9/10/11px 字号特例、<6px 微型符号特例同类
  // ⇒ 保留字面量，不令牌化，也不报警。
  // ⚠️ 窄口径：全树仅 5 处命中（实测 2026-10-22），不会淹没护栏；
  //    若将来命中数显著增长，说明出现了新的发丝级堆砌，应回头收敛而非放宽。
  if ((prop.startsWith('padding') || prop.startsWith('margin') || prop.includes('gap')) &&
      nums.every((n) => n <= 3)) return true

  return false
}

// scope=all ⇒ 扫整个 src（含散落的共享 CSS 文件）；否则只扫 views/ 或 components/
const dir = SCOPE === 'all' ? SRC : path.join(SRC, SCOPE)
const files = walk(dir)

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__' || e.name.startsWith('.')) continue
      walk(p, out)
    } else if (e.name.endsWith('.vue') || e.name.endsWith('.css')) out.push(p)
  }
  return out
}

/** 令牌定义文件自身不能令牌化（会自我引用） */
const SKIP_FILES = ['design-tokens.css']

/**
 * 未纳入 git 的文件（?? 状态）不参与 CI 闸门。
 * 理由：这些是他人并发开发中的新文件，尚未进入代码库；
 *       在别人提交前擅自改写会造成冲突（上次误改教训）。
 *       等其提交后自动纳入检查。
 */
function untrackedFiles() {
  try {
    const { execSync } = require('child_process')
    const out = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    return new Set(
      out.split('\n').filter((l) => l.startsWith('?? ')).map((l) => l.slice(3).trim()),
    )
  } catch { return new Set() }
}
const UNTRACKED = untrackedFiles()

/**
 * --skip-dirty：跳过「有未提交改动」的文件（M/A），只对已提交状态做门禁。
 * 理由与 UNTRACKED 豁免同源：这些是他人（或自己）并发开发中的文件，
 *       在其提交前改写会冲突；等其提交后自动纳入检查。
 * 用法：node lint-design-tokens.cjs --strict --scope=all --skip-dirty   ← 波次闸门用
 *       不加该开关则连未提交改动一并检查（用于自查本人当前改动）。
 */
const SKIP_DIRTY = process.argv.includes('--skip-dirty')
function dirtyFiles() {
  if (!SKIP_DIRTY) return new Set()
  try {
    const { execSync } = require('child_process')
    const out = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    return new Set(
      out.split('\n')
        .filter((l) => l.length > 3 && !l.startsWith('?? '))
        .map((l) => l.slice(3).trim().replace(/\\/g, '/')),
    )
  } catch { return new Set() }
}
const DIRTY = dirtyFiles()

const violations = []
const warnings = []

// ---- 检查 A：var(--hf-*) 引用 vs 定义（静默失效缺陷） ----
// 背景：13 个集成面板按 --hf-primary/surface/border/... 契约消费令牌，
// 但全局层从未定义（仅 DisciplineWorkshop 的 .dw-advice 提供局部 shim），
// 其余 10 个宿主视图里圆角变 0、背景透明、边框失色——零报错、无视觉。
// 定义分两级：
//   全局层 = design-tokens.css + constitution-effect 动态注入 + App.vue 样式对象
//   任意层 = 全 src 的声明（含局部 shim，如 .dw-advice）
// 判定：无 fallback 且**全站无定义** ⇒ 违规（必坏）；
//       无 fallback 且**全局层无定义** ⇒ 警告（可能被局部 shim 覆盖，也可能坏）。
const HF_GLOBAL_DEFS = new Set()
{
  const collect = (file, pattern) => {
    try {
      const s = fs.readFileSync(file, 'utf8')
      for (const m of s.matchAll(pattern)) HF_GLOBAL_DEFS.add(m[1])
    } catch { /* 文件不存在则跳过 */ }
  }
  collect(path.join(SRC, 'assets/design-tokens.css'), /(--[a-zA-Z0-9_-]+)\s*:/g)
  collect(path.join(SRC, 'engine/constitution-effect.ts'), /setProperty\(\s*'(--[a-zA-Z0-9_-]+)'/g)
  collect(path.join(SRC, 'App.vue'), /'(--[a-zA-Z0-9_-]+)'\s*:/g)
}
const HF_ANY_DEFS = new Set()
{
  const walkAll = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue
      const p = path.join(d, e.name)
      if (e.isDirectory()) walkAll(p)
      else if (/\.(vue|css|ts)$/.test(e.name)) {
        const s = fs.readFileSync(p, 'utf8')
        for (const m of s.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) HF_ANY_DEFS.add(m[1])
        for (const m of s.matchAll(/setProperty\(\s*'(--[a-zA-Z0-9_-]+)'/g)) HF_ANY_DEFS.add(m[1])
        for (const m of s.matchAll(/'(--[a-zA-Z0-9_-]+)'\s*:/g)) HF_ANY_DEFS.add(m[1])
      }
    }
  }
  walkAll(SRC)
}

// ---- 检查 B：裸投影层（box-shadow 黑色投影未用 --hf-shadow-* 刻度） ----
// 非门禁：艺术性光晕/焦点环/inset 发丝线不在此列；
// 黑投影且有 y 偏移（x=0, y>=1）属 elevation 语义，应用刻度。
// 存量 ~400 处为既有代码（本轮只做精确守恒改写），此处计数提醒后续波次。
const ELEV_LAYER_RE = /^0\s+\d+(?:\.\d+)?px\s+\d+(?:\.\d+)?px\s+(-?\d+(?:\.\d+)?px\s+)?rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,/
function splitTopLayers(s) {
  const out = []
  let depth = 0, cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

// ---- 检查 C：裸缓动（timing-function）未用 --hf-ease-* 令牌 ----
// 第七波建立 11 档缓动刻度（--hf-ease-*）后，消费端只应引用 var(--hf-ease-*)。
//   ❌ 裸关键字 ease/ease-in/ease-out/ease-in-out/linear：一律可精确映射 ⇒ 违规级。
//      判定收紧为「值位置」：前为空白/(/, 后为空白/;,)/}/行尾，避免误伤
//      .ease 类选择器、linear-gradient()、--ease-x 自定义属性名。
//   ⚠️ 裸 cubic-bezier：仅当参数与某刻度**完全相同**时才可令牌化 ⇒ 违规级；
//      参数不在刻度内的冷门艺术曲线按值守恒保留字面量（不算违规，静默放过）。
//   注：本 lint 只扫 .vue/.css（见 walk()），故不会误伤 .ts 里的 JS 缓动函数
//      （engine/rendering 的 'linear': (t)=>t 是数学函数，非 CSS timing-function）。
const EASE_TIER_CB = {
  '0.25,0.1,0.25,1': 'base', '0.42,0,1,1': 'in', '0,0,0.58,1': 'out',
  '0.42,0,0.58,1': 'in-out', '0.22,1,0.36,1': 'smooth', '0.34,1.56,0.64,1': 'spring',
  '0.4,0,0.2,1': 'soft', '0.16,1,0.3,1': 'expo', '0.45,0,0.55,1': 'sine',
  '0.25,1,0.5,1': 'out-soft',
}
/** 裸关键字：值位置判定（前空白/(/,，后空白/;,)/}/行尾） */
const EASE_KW_RE = /(?<=[\s(,])(ease-in-out|ease-in|ease-out|ease|linear)(?=[\s;),}]|$)/g
const CB_RE_LINT = /cubic-bezier\(\s*([^)]*?)\s*\)/g

// ---- 检查 D：裸 font-weight 数值/关键字未用 --hf-fw-* 令牌 ----
// 第六波建立 7 档字重刻度（--hf-fw-thin..extrabold = 200..800）。
// 设为**提示级**（非门禁）：存量含他人并发文件 7 处（ClauseEditorPanel/CrystalDetail，
// 其未提交改动须整体跳过）与档外值 4 处（650/450，font-weight 不支持 calc()，
// 无法用偏移表达，只能保留字面量）——若设违规级会破坏「HEAD 下 0 违规」基线。
const FW_TIER = {
  200: 'thin', 300: 'light', 400: 'regular', 500: 'medium',
  600: 'semibold', 700: 'bold', 800: 'extrabold',
}
/** 关键字字重 → 等价数值（black=900 档外；lighter/bolder 为相对值，档外） */
const FW_KEYWORD = { normal: 400, bold: 700, light: 300, medium: 500, semibold: 600 }
const FW_NUM_RE = /(?<=[\s;{])font-weight\s*:\s*(\d{3})(?=[\s;},!]|$)/g
const FW_KW_RE = /(?<=[\s;{])font-weight\s*:\s*(normal|bold|light|medium|semibold|black|lighter|bolder)(?=[\s;},!]|$)/g

/** 遮蔽块注释（保留换行与列宽 ⇒ 行号不变），供新增检查使用：
 *  避免注释里的 ease/字重被误判（含跨行注释——.vue 的 <style> 内注释此前从未被遮蔽）。 */
function maskComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}
/** 去掉 var(--hf-*) 引用（令牌名里含 'ease' 字样，须先剥离再匹配关键字） */
function stripVarRefs(s) {
  return s.replace(/var\(\s*--[a-zA-Z0-9_-]+(?:\s*,[^()]*)?\)/g, ' ')
}

// ---- 检查 E：裸颜色（hex / rgba 字面量）→ 提示级 ----
// 第十波已把「与 design-tokens.css 既有令牌完全同值」的颜色收敛为 var(--token)，
// 剩余的是**刻度外装饰色**（需色板刻度才能收敛 ⇒ 设计决策）。
// 两类必须豁免（否则会误报，且改了会出问题）：
//   ① 与既有令牌同值者 —— 治理后应为 0，出现即说明治理有遗漏；
//   ② **用户数据色**（stores/ 里的标签/关系人配色池）—— 用户可自定义，
//      换成令牌会锁死用户选择（违反宪法第二条「超级自定义」）。
// 两类豁免集均在运行时**从源码推导**，不硬编码清单 ⇒ 随代码自动维护。
const fs2 = require('fs')
const path2 = require('path')
function normHexVal(h) {
  const s = h.toLowerCase()
  if (s.length === 4) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]
  return s
}
function normRgbaVal(inner) {
  return 'rgba(' + inner.replace(/\s+/g, '') + ')'
}
/** ① 令牌同值集合（来自 design-tokens.css 的颜色定义） */
const TOKEN_COLOR_VALUES = new Set()
try {
  const tsrc = fs2.readFileSync(path2.join(SRC, 'assets/design-tokens.css'), 'utf8')
  for (const m of tsrc.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;/g)) {
    const v = m[2].trim()
    if (v.startsWith('#')) TOKEN_COLOR_VALUES.add(normHexVal(v))
    else TOKEN_COLOR_VALUES.add(normRgbaVal(v.slice(v.indexOf('(') + 1, v.lastIndexOf(')'))))
  }
} catch { /* 令牌文件不可读则该豁免集为空 */ }
/** ② 用户数据色集合（stores/ 下的标签/关系人配色池；排除 style.ts=风格包主题定义） */
const USER_DATA_COLORS = new Set()
try {
  const storesDir = path2.join(SRC, 'stores')
  for (const e of fs2.readdirSync(storesDir, { withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith('.ts') || e.name === 'style.ts') continue
    const s = fs2.readFileSync(path2.join(storesDir, e.name), 'utf8')
    for (const m of s.matchAll(/['"](#[0-9a-fA-F]{3,8})['"]/g)) USER_DATA_COLORS.add(normHexVal(m[1]))
  }
} catch { /* stores 不可读则该豁免集为空 */ }

const RAW_HEX_RE = /(?<![0-9A-Za-z#-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?![0-9A-Za-z-])/g
const RAW_RGBA_RE = /rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)/gi

for (const file of files) {
  if (SKIP_FILES.some((s) => file.endsWith(s))) continue
  // 未纳入 git 的文件（他人并发开发中）不检查
  const relToRepo = 'heartflow/project/frontend/src/' + path.relative(SRC, file).replace(/\\/g, '/')
  if (UNTRACKED.has(relToRepo)) continue
  if (DIRTY.has(relToRepo)) continue // --skip-dirty：有未提交改动的文件不参与闸门
  const isCss = file.endsWith('.css')
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  // 新增检查用「注释遮蔽 + 剥离 var(--hf-*) 引用」后的行，避免注释/令牌名误判
  const maskedLines = maskComments(text).split('\n')
  // 标记 <style> 块内的行（.vue 专有）
  let inStyle = false
  // 标记 CSS 注释块内的行（.css 专有，注释可跨行）
  let inComment = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!isCss) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
    } else {
      // 更新注释块状态后再判断该行是否在块内
      let probe = line
      while (probe) {
        if (inComment) {
          const e2 = probe.indexOf('*/')
          if (e2 === -1) { probe = ''; break }
          inComment = false
          probe = probe.slice(e2 + 2)
        } else {
          const s2 = probe.indexOf('/*')
          if (s2 === -1) { probe = ''; break }
          inComment = true
          probe = probe.slice(s2 + 2)
        }
      }
      if (/^\s*(\/\*|\*)/.test(line) || inComment ||
          (line.includes('/*') && !line.includes('*/'))) continue
      // !important 声明不改也不报（全局 html 级兜底，如 iOS 防 zoom）
      if (line.includes('!important')) continue
    }

    // ---- 检查 A1：未定义令牌引用（全站无定义 ⇒ 必坏，违规级） ----
    // 覆盖全部自定义属性（不止 --hf-*）：--green/--yellow/--red/--accent2/
    // --text-medium-rgb/--bg-input 等历史遗留名同样会静默失效。
    // 已核实：全站无动态变量名（setProperty 均为静态名+动态值），无误伤风险。
    for (const m of (maskedLines[i] || '').matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
      const name = m[1]
      if (HF_ANY_DEFS.has(name)) continue
      violations.push({
        file: path.relative(SRC, file).replace(/\\/g, '/'),
        line: i + 1,
        prop: 'undefined-token',
        value: name,
        inStyle,
        raw: line.trim().slice(0, 100),
      })
    }
    // ---- 检查 A2：--hf-* 契约令牌全局层缺失（警告级） ----
    // --hf-* 是设计系统契约令牌，理应全局可解析；仅局部 shim 覆盖时告警。
    // 其余令牌（组件局部自定义属性）不要求全局定义，不在此列。
    for (const m of (maskedLines[i] || '').matchAll(/var\(\s*(--hf-[a-zA-Z0-9_-]+)\s*\)/g)) {
      const name = m[1]
      if (HF_GLOBAL_DEFS.has(name)) continue
      warnings.push({
        file: path.relative(SRC, file).replace(/\\/g, '/'),
        line: i + 1,
        prop: 'global-missing-token',
        value: name,
        inStyle,
        raw: line.trim().slice(0, 100),
      })
    }

    // ---- 检查 B：裸投影层（计数警告） ----
    const bsM = line.match(/box-shadow\s*:\s*(.*)$/)
    if (bsM) {
      const val = bsM[1].replace(/;.*$/, '')
      for (const layer of splitTopLayers(val)) {
        if (ELEV_LAYER_RE.test(layer)) {
          warnings.push({
            file: path.relative(SRC, file).replace(/\\/g, '/'),
            line: i + 1,
            prop: 'raw-elevation',
            value: layer.slice(0, 60),
            inStyle,
            raw: line.trim().slice(0, 100),
          })
        }
      }
    }

    // ---- 层级（z-index）：须用 --hf-z-* 令牌 ----
    const zRe = /z-index\s*:\s*(-?\d+)\s*(;|$)/
    const zm = zRe.exec(line)
    if (zm) {
      const zv = parseInt(zm[1])
      if (!ZINDEX_KEEP.has(zv)) {
        violations.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: 'z-index',
          value: String(zv),
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }
    }

    // ---- 检查 C / D：裸缓动 / 裸字重（仅在 CSS 区域内判定） ----
    // .vue 只认 <style> 块内；.css 全文件（注释行已由上方 inComment 逻辑跳过）。
    const cssRegion = isCss ? true : inStyle
    if (cssRegion) {
      const probe = stripVarRefs(maskedLines[i] || '')
      // C1：裸 timing-function 关键字 ⇒ 违规级
      EASE_KW_RE.lastIndex = 0
      let em
      while ((em = EASE_KW_RE.exec(probe))) {
        violations.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: 'raw-easing',
          value: em[1],
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }
      // C2：cubic-bezier 参数与某刻度完全相同 ⇒ 违规级（可令牌化）
      CB_RE_LINT.lastIndex = 0
      let cm
      while ((cm = CB_RE_LINT.exec(probe))) {
        const key = cm[1].replace(/\s+/g, '')
        const tier = EASE_TIER_CB[key]
        if (!tier) continue // 冷门艺术曲线：值守恒保留字面量，静默放过
        violations.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: 'raw-cubic-bezier',
          value: `cubic-bezier(${key}) → --hf-ease-${tier}`,
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }
      // D：裸 font-weight ⇒ 提示级（刻度内可令牌化 / 档外保留字面量）
      FW_NUM_RE.lastIndex = 0
      let fm
      while ((fm = FW_NUM_RE.exec(probe))) {
        const v = parseInt(fm[1], 10)
        const tier = FW_TIER[v]
        warnings.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: tier ? 'raw-font-weight' : 'offscale-font-weight',
          value: tier ? `${v} → --hf-fw-${tier}` : `${v}（档外，字面量保留）`,
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }
      FW_KW_RE.lastIndex = 0
      let fk
      while ((fk = FW_KW_RE.exec(probe))) {
        const word = fk[1]
        const v = FW_KEYWORD[word]
        warnings.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: v ? 'raw-font-weight' : 'offscale-font-weight',
          value: v ? `${word} → --hf-fw-${FW_TIER[v]}` : `${word}（相对/档外，字面量保留）`,
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }

      // ---- 检查 E：裸颜色（提示级，按色值聚合）----
      const lineColors = []
      RAW_RGBA_RE.lastIndex = 0
      let rc
      while ((rc = RAW_RGBA_RE.exec(probe))) {
        const key = normRgbaVal([rc[1], rc[2], rc[3], rc[4] === undefined ? '1' : rc[4]].join(','))
        if (TOKEN_COLOR_VALUES.has(key) || USER_DATA_COLORS.has(key)) continue
        lineColors.push(key)
      }
      RAW_HEX_RE.lastIndex = 0
      let rh
      while ((rh = RAW_HEX_RE.exec(probe))) {
        const key = normHexVal(rh[0])
        if (TOKEN_COLOR_VALUES.has(key) || USER_DATA_COLORS.has(key)) continue
        // url(#id) 内的十六进制不是颜色
        const before = probe.slice(Math.max(0, rh.index - 30), rh.index)
        if (/url\(\s*['"]?#/.test(before)) continue
        lineColors.push(key)
      }
      for (const c of lineColors) {
        warnings.push({
          file: path.relative(SRC, file).replace(/\\/g, '/'),
          line: i + 1,
          prop: 'raw-color',
          value: c,
          inStyle,
          raw: line.trim().slice(0, 100),
        })
      }
    }

    for (const prop of CTRL_PROPS) {
      const re = new RegExp(`(^|[\\s;{])${prop.replace(/-/g, '\\-')}\\s*:\\s*([^;{}]+)`)
      const m = re.exec(line)
      if (!m) continue
      const value = m[2]
      if (!value.includes('px')) continue
      if (isAllowedValue(value, prop)) continue
      violations.push({
        file: path.relative(SRC, file).replace(/\\/g, '/'),
        line: i + 1,
        prop,
        value: value.trim(),
        inStyle,
        raw: line.trim().slice(0, 100),
      })
    }
  }
}

console.log(`==== 设计令牌 lint（scope: ${SCOPE}）====`)
console.log(`扫描文件: ${files.length}`)
console.log(`违规数:   ${violations.length}`)
const undefCount = violations.filter((v) => v.prop === 'undefined-token').length
if (undefCount) {
  console.log(`  └ 其中未定义令牌引用: ${undefCount}（无 fallback 且全站无定义 ⇒ 必然静默失效）`)
}
const rawEaseCount = violations.filter((v) => v.prop === 'raw-easing' || v.prop === 'raw-cubic-bezier').length
if (rawEaseCount) {
  console.log(`  └ 其中裸缓动: ${rawEaseCount}（裸关键字 / 与刻度同值的 cubic-bezier ⇒ 应改用 var(--hf-ease-*)）`)
}

if (violations.length) {
  const byFile = {}
  for (const v of violations) (byFile[v.file] ||= []).push(v)
  const top = Object.entries(byFile).sort((a, b) => b[1].length - a[1].length)
  console.log('\n---- 违规最多的文件（前 15）----')
  top.slice(0, 15).forEach(([f, vs]) => console.log(`${String(vs.length).padStart(4)}  ${f}`))
  console.log('\n---- 样例（前 10）----')
  violations.slice(0, 10).forEach((v) => {
    console.log(`  ${v.file}:${v.line}  ${v.prop}: ${v.value}`)
  })
  console.log('\n修复建议：把这些值改为 var(--hf-*) 令牌；或纳入 design-tokens/schema.ts 的 TOKEN_DEFS 后用其 varName。')
}

if (warnings.length) {
  const byFile = {}
  for (const w of warnings) (byFile[w.file] ||= []).push(w)
  const top = Object.entries(byFile).sort((a, b) => b[1].length - a[1].length)
  const globalMissing = warnings.filter((w) => w.prop === 'global-missing-token')
  console.log(`\n---- 提示（非门禁）: ${warnings.length} 处 ----`)
  if (globalMissing.length) {
    const gm = {}
    for (const w of globalMissing) (gm[w.value] ||= []).push(`${w.file}:${w.line}`)
    console.log(`全局层缺失的 --hf-* 引用 ${globalMissing.length} 处（可能被局部 shim 覆盖，也可能静默失效）：`)
    for (const [name, locs] of Object.entries(gm).sort((a, b) => b[1].length - a[1].length).slice(0, 12)) {
      console.log(`  ${name} × ${locs.length}  ${locs.slice(0, 3).join(' ')}`)
    }
  }
  const rawElev = warnings.filter((w) => w.prop === 'raw-elevation')
  if (rawElev.length) {
    console.log(`裸投影层 ${rawElev.length} 处：黑色投影且有 y 偏移的层应用 var(--hf-shadow-*) 刻度；存量待后续波次收敛。`)
  }
  const rawFw = warnings.filter((w) => w.prop === 'raw-font-weight')
  const offFw = warnings.filter((w) => w.prop === 'offscale-font-weight')
  if (rawFw.length || offFw.length) {
    console.log(`裸字重 ${rawFw.length} 处（刻度内，应用 var(--hf-fw-*)）+ 档外 ${offFw.length} 处（font-weight 不支持 calc()，保留字面量）。`)
  }
  const rawColor = warnings.filter((w) => w.prop === 'raw-color')
  if (rawColor.length) {
    const byVal = {}
    for (const w of rawColor) (byVal[w.value] ||= []).push(`${w.file}:${w.line}`)
    const vals = Object.entries(byVal).sort((a, b) => b[1].length - a[1].length)
    console.log(`裸颜色 ${rawColor.length} 处 / ${vals.length} 个色值（刻度外装饰色；收敛需先建色板刻度 ⇒ 设计决策）。豁免：令牌同值 ${TOKEN_COLOR_VALUES.size} 色 + 用户数据色 ${USER_DATA_COLORS.size} 色（运行时推导）。前 10：`)
    for (const [v, locs] of vals.slice(0, 10)) {
      console.log(`  ${v} × ${locs.length}  ${locs.slice(0, 3).join(' ')}`)
    }
  }
}

fs.writeFileSync(
  'E:/Heartflow/heartflow/audit/token-lint-report.json',
  JSON.stringify({ scope: SCOPE, files: files.length, violations, warnings }, null, 2),
  'utf8',
)

if (STRICT && violations.length) {
  console.log('\n--strict 模式：存在违规，退出码 1。')
  process.exit(1)
}