#!/usr/bin/env node
/**
 * 撤销 rewrite-ease-tokens.cjs 早期版本（双转义字符类 bug）造成的「标识符损坏」。
 *
 * 症状：裸 ease 关键字以「子串」方式替换，导致标识符被破坏
 *   .cstp-release        → .cstp-relvar(--hf-ease-base)
 *   .rw-alloc-increase   → .rw-alloc-incrvar(--hf-ease-base)
 *   .gov-released        → .gov-relvar(--hf-ease-base)d
 *
 * 判定：合法 CSS 值里 var(--hf-ease-*) 前面只可能是空白 / ':' / ',' / '('，
 *       绝不会紧跟字母。故「字母 + var(--hf-ease-*)」必为损坏 → 精确还原。
 *
 * 只处理 5 个受影响文件，绝不触碰其它内容（他人并发改动、本人合法缓动改写均不受影响）。
 */
const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const TARGETS = [
  'components/ClarionStatsPanel.vue',
  'components/DesktopCompanionPanel.vue',
  'views/Reward.vue',
  'views/TimelineIndex.vue',
  'views/StarChart.vue',
]

// 令牌名 → 原始关键字（还原用）
const KW = {
  base: 'ease', in: 'ease-in', out: 'ease-out', 'in-out': 'ease-in-out',
  linear: 'linear', smooth: 'smooth', spring: 'spring', soft: 'soft',
  expo: 'expo', sine: 'sine', 'out-soft': 'out-soft',
}

const BAD = /([A-Za-z])var\(--hf-ease-([a-z-]+)\)/g

let total = 0
for (const rel of TARGETS) {
  const p = path.join(SRC, rel)
  if (!fs.existsSync(p)) { console.log('  跳过（不存在）' + rel); continue }
  const raw = fs.readFileSync(p, 'utf8')
  const hasCRLF = raw.includes('\r\n')
  const text = raw.replace(/\r\n/g, '\n')
  const hits = []
  const out = text.replace(BAD, (m, pre, tok) => {
    const kw = KW[tok]
    if (!kw) return m // 未知令牌不动，避免误改
    hits.push(m + ' → ' + pre + kw)
    return pre + kw
  })
  if (hits.length) {
    fs.writeFileSync(p, out.replace(/\n/g, hasCRLF ? '\r\n' : '\n'), 'utf8')
    console.log(rel + '  修复 ' + hits.length + ' 处：')
    for (const h of hits) console.log('    ' + h)
    total += hits.length
  } else {
    console.log(rel + '  无损坏（跳过）')
  }
}
console.log('\n合计修复：' + total + ' 处')
