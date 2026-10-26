// W2 第十批-C 自动修复器：把浅底对比度不足的文本类改为「组件级令牌 + 浅底后代选择器覆写」。
// 设计铁律：深底逐字节不变（fallback = 原色/原 alpha）；只改浅底；不动全局令牌、不动 :root。
//
// 用法：node audit/_w2_applyfix.cjs            （处理 _w2_groups.json 中所有文件）
//       node audit/_w2_applyfix.cjs --dry      （只分析不写盘）
// 输出：audit/_w2_applyfix.log （每条 应用/跳过/标记 记录）
const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')
const groups = require('./_w2_groups.json')
const map = require('./_w2_attr_map3.json')
const flat = []
groups.forEach(g => g.forEach(f => { if (!flat.includes(f)) flat.push(f) }))

// ---- 工具 ----
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, '')
const lumOf = (s) => {
  const m = String(s).match(/(\d+)\D+(\d+)\D+(\d+)/); if (!m) return null
  const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
  return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3])
}
const tokenOf = (cls) => '--w2-' + cls.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') + '-fg'
const selOf = (cls) => '.' + cls

// 语义色（浅底→浅底深版，保留色相；取值在 rgb(245,243,238) 类底色上 ratio≥4.5）
// 键：去空格小写后的颜色字符串；值：浅底覆写色（已验证≥4.5）
const SEM = {
  'rgb(52,211,153)': '#1f8f63',
  'rgb(207,224,255)': '#2f5fc0',
  'rgb(200,162,74)': '#806527',
  'rgb(138,184,122)': '#3c6b34',
  'rgb(138,154,122)': '#5a6647',
  'rgb(201,214,184)': '#5e7042',
  'rgb(138,148,173)': '#4a5a8c',
  'rgb(138,151,173)': '#4a5a8c',
  'rgb(106,186,122)': '#2f7a45',
  'rgb(90,184,160)': '#1f8f63',
  'rgb(232,192,96)': '#876514',
  'rgb(224,184,138)': '#875924',
  'rgb(138,154,168)': '#4a5a6e',
  'rgb(138,154,184)': '#4a5a8c',
  'rgb(230,216,196)': '#8a6a3a',
  'rgb(168,176,160)': '#5e6b54',
  'rgb(160,155,145)': '#6b6256',
  'rgb(167,227,201)': '#267653',
  'rgb(154,149,142)': '#6b6256',
  'rgb(168,158,144)': '#6b6256',
  'rgb(185,176,232)': '#4a3fb0',
  'rgb(138,180,255)': '#2f5fc0',
  'rgba(157,145,244,0.55)': '#624ecb',
  'rgba(157,145,244,0.6)': '#624ecb',
  'rgba(157,145,244,0.7)': '#624ecb',
}
// 白色文本（需在深色块上才合理，浅底上失败 → 标记手处，不自动翻深）
const WHITE = ['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0.9)', 'rgb(255,255,255)', 'rgba(255,255,255,1)', 'rgba(255,255,255)']

const log = []
const fmt = (o) => log.push(o)
let applied = 0, flagged = 0, skipped = 0

// 在文本中定位 .cls 的某条规则区间（返回 [start, end] 含花括号）
function findRule(text, cls) {
  const re = new RegExp('\\.' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])', 'g')
  let m, best = null
  while ((m = re.exec(text))) {
    const i = m.index
    // 该选择器所在规则：向前找上一个 '}' 或 style 起点，向后找匹配 '}'
    let bs = text.lastIndexOf('}', i); bs = bs === -1 ? 0 : bs + 1
    // 但需确保 bs 在 style 块内（粗略：向前到最近 '>' 或 '{'）
    let be = text.indexOf('}', i)
    if (be === -1) continue
    // 校验区间内含 '{'
    if (text.slice(bs, be).includes('{')) {
      // 取首个含 color 的规则
      const frag = text.slice(bs, be + 1)
      if (frag.includes('color')) { best = [bs, be + 1]; break }
      if (!best) best = [bs, be + 1]
    }
  }
  return best
}

for (const file of flat) {
  const recs = map[file]
  if (!recs) { fmt(`SKIP  ${file}  (归因地图无记录)`); skipped++; continue }
  const p = path.join(SRC, file)
  if (!fs.existsSync(p)) { fmt(`SKIP  ${file}  (文件不存在)`); skipped++; continue }
  let txt = fs.readFileSync(p, 'utf8')
  // 该类在文件中是否已有浅底覆写（幂等）
  const hasOverride = (cls) => txt.includes(`[data-bg="light"] ${selOf(cls)}`) || txt.includes(`[data-bg="light"]${selOf(cls)}`)
  // 聚合到类（取代表性记录）
  const byCls = {}
  for (const r of recs) {
    const cb = lumOf(r.bgColor)
    if (cb !== null && cb < 0.6) { (byCls[r.cls] = byCls[r.cls] || {n:0,excl:0,sample:null}).excl = (byCls[r.cls]?.excl||0)+1; continue }
    const o = byCls[r.cls] || (byCls[r.cls] = { n: 0, sample: null, excl: 0 })
    o.n++; if (!o.sample) o.sample = r
  }
  const overrides = [] // 本文件待追加的覆写块
  let fileApplied = 0
  for (const [cls, v] of Object.entries(byCls)) {
    if (v.excl > 0 && v.n === 0) { fmt(`EXCL  ${file} .${cls}  (深底深字 ${v.excl} 例，另批处理)`); skipped++; continue }
    if (hasOverride(cls)) { fmt(`DONE  ${file} .${cls}  (已有浅底覆写，跳过)`); skipped++; continue }
    const r = v.sample
    const cRaw = r.color
    const cNorm = norm(cRaw)
    const rule = findRule(txt, cls)
    if (!rule) { fmt(`FLAG  ${file} .${cls}  (源文件找不到含 color 的 .${cls} 规则)  measured=${cRaw}`); flagged++; continue }
    const tok = tokenOf(cls)
    let [rs, re] = rule
    let frag = txt.slice(rs, re)
    // 解析实测基色 RGB + alpha（决定暗墨 vs 语义色）
    const mMeas = cRaw.match(/rgba?\(([^)]+)\)/)
    const mq = mMeas ? mMeas[1].split(/[,\s/]+/).filter(Boolean).map(Number) : null
    const baseRGB = mq ? mq.slice(0, 3).join(', ') : null
    const baseLum = baseRGB ? lumOf('rgb(' + mq.slice(0, 3).join(', ') + ')') : null
    let kind = null, lightVal = null, newDecl = null, declColor = null
    const cm = frag.match(/color\s*:\s*([^;]+);/)
    if (!cm) {
      // 规则无 color 声明（颜色继承自父级）：按实测基色决定浅底直接给色
      if (baseLum !== null && baseLum < 0.18) {
        kind = 'dark-nc'; lightVal = `rgba(${baseRGB}, 0.9)`
      } else if (SEM[cNorm]) {
        kind = 'sem-nc'; lightVal = SEM[cNorm]
      } else if (WHITE.includes(cNorm)) {
        fmt(`FLAG  ${file} .${cls}  (白色文本浅底失败=${cRaw}，需确认深色块背景，手处)`); flagged++; continue
      } else {
        fmt(`FLAG  ${file} .${cls}  (规则无 color: 且无法归类，measured=${cRaw})`); flagged++; continue
      }
    } else {
      declColor = cm[1].trim()
      const declNorm = norm(declColor)
      if (baseLum !== null && baseLum < 0.18) {
        // 暗墨（主墨/暖墨/强调紫等，实测基色 lum<0.18）：浅底翻 alpha 0.9（确保浅底 ratio≥4.5；深底 fallback 原值逐字节不变）
        kind = 'dark'; newDecl = `color: var(${tok}, ${declColor});`; lightVal = `rgba(${baseRGB}, 0.9)`
      } else if (SEM[declNorm] || SEM[cNorm]) {
        kind = 'sem'; newDecl = `color: var(${tok}, ${declColor});`; lightVal = SEM[declNorm] || SEM[cNorm]
      } else if (WHITE.includes(declNorm) || WHITE.includes(cNorm)) {
        fmt(`FLAG  ${file} .${cls}  (白色文本浅底失败=${cRaw}，需确认深色块背景，手处)`); flagged++; continue
      } else {
        fmt(`FLAG  ${file} .${cls}  (语义色无法映射 color=${declColor} measured=${cRaw})`); flagged++; continue
      }
    }
    if (kind === 'op') {
      overrides.push(`[data-bg="light"] ${selOf(cls)} { opacity: ${lightVal}; }`)
      fmt(`APPLY ${file} .${cls}  [op] 浅底提 opacity ${lightVal} (基线保持)  (${v.n}例)`)
    } else if (kind === 'dark-nc' || kind === 'sem-nc') {
      overrides.push(`[data-bg="light"] ${selOf(cls)} { color: ${lightVal}; }`)
      fmt(`APPLY ${file} .${cls}  [${kind}] 无 color 声明→浅底直接 color: ${lightVal} (深底继承不变)  (${v.n}例)`)
    } else {
      const newFrag = frag.replace(/color\s*:\s*[^;]+;/, newDecl)
      txt = txt.slice(0, rs) + newFrag + txt.slice(re)
      overrides.push(`[data-bg="light"] ${selOf(cls)} { ${tok}: ${lightVal}; }`)
      fmt(`APPLY ${file} .${cls}  [${kind}] color: ${declColor} → var(${tok}, …) | 浅底 ${tok}: ${lightVal}  (${v.n}例)`)
    }
    applied++; fileApplied++
  }
  if (overrides.length && !DRY) {
    const block = `\n\n/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。\n   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；\n   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */\n` + overrides.join('\n') + '\n'
    // 插入到 scoped style 块的 </style> 之前
    const idxScoped = txt.indexOf('<style scoped>')
    let insertAt
    if (idxScoped !== -1) insertAt = txt.indexOf('</style>', idxScoped)
    else insertAt = txt.lastIndexOf('</style>')
    if (insertAt === -1) { fmt(`ERR   ${file}  找不到 </style>，覆写未写入！`); continue }
    txt = txt.slice(0, insertAt) + block + txt.slice(insertAt)
    fs.writeFileSync(p, txt)
    fmt(`WRITE ${file}  +${overrides.length} 覆写 (${fileApplied} 类)`)
  } else if (overrides.length && DRY) {
    fmt(`DRY   ${file}  将写入 ${overrides.length} 覆写（未写盘）`)
  }
}

fs.writeFileSync('audit/_w2_applyfix.log', log.join('\n') + `\n\n=== 汇总 ===\nAPPLY=${applied} FLAG=${flagged} SKIP=${skipped}\n`)
console.log('DONE. APPLY=' + applied + ' FLAG=' + flagged + ' SKIP=' + skipped + '  → audit/_w2_applyfix.log')
