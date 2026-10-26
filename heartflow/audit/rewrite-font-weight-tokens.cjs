#!/usr/bin/env node
/**
 * 字重令牌化：font-weight 数值字面量 → --hf-fw-* 令牌（值守恒）。
 *
 * 档位（CSS 标准关键字数值，命名即关键字）：
 *   200 thin / 300 light / 400 regular / 500 medium /
 *   600 semibold / 700 bold / 800 extrabold
 * 离群值（450/650 各 2 处，RelationHall / GardenNarrativePanel 可变字体微调）
 * 不映射、保留字面量——映射会改渲染值，违背值守恒。
 *
 * 范围：.vue <style> 块与 .css 的 font-weight 声明。不含：
 *   - .ts（data-port-converter / markdown-export / health-report 等导出模板
 *     字符串——外部浏览器无 --hf-fw-* 上下文，改写会静默丢字重）；
 *   - font: 简写内的字重（全仓 0 处，无需处理）；
 *   - var(...) 形态（当前 0 处；即便存在也不会匹配数字正则）。
 *
 * 并发排除：git 未跟踪 ?? 文件 + SKIP_CONCURRENT（他人活跃改写中的已跟踪文件，
 * 实证为大规模不对称功能改动；脚本改写会与其未提交改动纠缠）。
 *
 * 用法：node audit/rewrite-font-weight-tokens.cjs [--dry] [--file=相对src路径]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

// ---- 档位表：数值 → 令牌键 ----
const WEIGHT_MAP = new Map([
  [200, 'thin'], [300, 'light'], [400, 'regular'], [500, 'medium'],
  [600, 'semibold'], [700, 'bold'], [800, 'extrabold'],
])

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** git 未跟踪文件集合（他人并发开发中，不碰）。路径保持正斜杠（与 git status 输出一致）。
 *  同时返回**实时**已修改集合（M/A/D 等）——第十六波发现：SKIP_CONCURRENT 硬编码集
 *  会随时间腐烂（AlmanacCalendar/AstronomyCalendarPanel 在 wave6 时 clean，现已被
 *  他人并发改写），硬编码口径会把在途文件误判为可收 ⇒ 违反「非己勿动」。
 *  故并轨为实时 status 口径（与 rewrite-color-tokens.cjs / rewrite-rgba-base-tokens.cjs 一致）。 */
function gitStatusSets() {
  const untracked = new Set()
  const modified = new Set()
  try {
    const raw = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    for (const line of raw.split('\n')) {
      if (line.startsWith('?? ')) untracked.add(line.slice(3).trim())
      else if (line.length > 3 && line[2] === ' ') {
        const st = line.slice(0, 2)
        if (/^.[MADRCU]/.test(st) || /^[MADRCU].$/.test(st)) modified.add(line.slice(3).trim())
      }
    }
  } catch { /* git 不可用时退化为不排除 */ }
  return { untracked, modified }
}

/** 他人并发活跃编辑中的已跟踪文件（git M 大规模功能改动，非字重令牌范畴）——
 *  脚本改写会与其未提交改动写冲突/污染，须整体跳过，待其提交后单独治理。
 *  实证：git diff --numstat 大规模不对称增删（SeasonalRituals 137/129 等）。 */
const SKIP_CONCURRENT = new Set([
  'views/SeasonalRituals.vue',
  'components/ClauseEditorPanel.vue',
  'components/Astrolabe.vue',
  'components/CrystalDetail.vue',
])

// ---- 主流程 ----
const { untracked, modified } = gitStatusSets()
let files = walk(SRC, [])
if (ONLY) files = files.filter((f) => f.replace(/\\/g, '/').endsWith(ONLY))
const skipped = []
files = files.filter((f) => {
  const relToRepo = 'heartflow/project/frontend/' + path.relative('E:/Heartflow/heartflow/project/frontend', f).replace(/\\/g, '/')
  if (untracked.has(relToRepo)) { skipped.push([path.relative(SRC, f).replace(/\\/g, '/'), '未跟踪']); return false }
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  if (SKIP_CONCURRENT.has(rel)) { skipped.push([rel, '并发改写(legacy)']); return false }
  if (modified.has(relToRepo)) { skipped.push([rel, '并发改写(实时M)']); return false }
  return true
})

// 属性边界用 (?:^|[;{\s]) 防误伤 xfont-weight 之类前缀名；
// 捕获组 1 = "font-weight:" 及两侧空白（原样回写，保持格式）。
const FW_RE = /((?:^|[;{\s])font-weight\s*:\s*)(\d+)/g

let totalHits = 0
const changedFiles = []
const unmapped = new Map()

for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const isVue = f.endsWith('.vue')
  let text = fs.readFileSync(f, 'utf8')
  const lines = text.split('\n')
  let inStyle = false
  let inComment = false
  let fileHits = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      // vue style 块内的轻量注释防线（当前全仓注释内 0 处，防御性保留）
      if (/^\s*(\/\*|\*)/.test(line)) continue
    } else {
      // .css：注释块状态跟踪（与 motion 脚本同范式）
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
      if (/^\s*(\/\*|\*)/.test(line) || inComment || (line.includes('/*') && !line.includes('*/'))) continue
    }
    if (!inStyle && !f.endsWith('.css')) continue // vue template/script 区不碰

    FW_RE.lastIndex = 0
    let m
    let out = ''
    let last = 0
    let lineHits = 0
    while ((m = FW_RE.exec(line))) {
      const before = line.slice(0, m.index)
      // 匹配点之前出现注释起始符 ⇒ 位于注释内，跳过（不推进 last，原样保留）
      if (before.includes('/*')) continue
      const key = WEIGHT_MAP.get(parseInt(m[2], 10))
      if (!key) {
        const v = m[2]
        unmapped.set(v, (unmapped.get(v) || 0) + 1)
        continue
      }
      out += line.slice(last, m.index) + m[1] + `var(--hf-fw-${key})`
      last = m.index + m[0].length
      lineHits++
    }
    if (lineHits > 0) {
      lines[i] = out + line.slice(last)
      fileHits += lineHits
    }
  }

  if (fileHits > 0) {
    totalHits += fileHits
    changedFiles.push([rel, fileHits])
    if (!DRY) fs.writeFileSync(f, lines.join('\n'), 'utf8')
  }
}

console.log(`${DRY ? '[dry] ' : ''}字重令牌化：${changedFiles.length} 文件 / ${totalHits} 处`)
if (VERBOSE || DRY) {
  for (const [rel, n] of changedFiles.sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(3)}  ${rel}`)
  }
}
if (skipped.length) {
  console.log(`跳过（他人并发）：${skipped.length} 文件`)
  for (const [rel, why] of skipped) console.log(`  [${why}] ${rel}`)
}
if (unmapped.size) {
  console.log('未映射（保留字面量，值守恒）：')
  for (const [k, v] of [...unmapped.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  font-weight: ${k} ×${v}`)
  }
}
