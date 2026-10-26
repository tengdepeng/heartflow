// b9a 临时工具：建类名索引并打印候选定义文件 + 打印指定 token 的深/浅值。
const fs = require('fs')
const path = require('path')

const FRONT = 'E:/Heartflow/heartflow/project/frontend'
const SRC = path.join(FRONT, 'src')

// ① 类名索引
const files = []
;(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(vue|css)$/.test(e.name)) files.push(p)
  }
})(SRC)

const idx = new Map()
const SEL = /\.(-?[_a-zA-Z][\w-]*)/g
for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const txt = fs.readFileSync(f, 'utf8')
  const blocks = []
  if (/\.css$/.test(f)) blocks.push(txt)
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g
  let m
  while ((m = re.exec(txt))) blocks.push(m[1])
  for (const b of blocks) {
    let mm
    SEL.lastIndex = 0
    while ((mm = SEL.exec(b))) {
      const c = mm[1]
      if (!idx.has(c)) idx.set(c, new Set())
      idx.get(c).add(rel)
    }
  }
}

// ② token 深/浅值
const css = fs.readFileSync(path.join(SRC, 'assets/design-tokens.css'), 'utf8')
function tokenVals(name) {
  const re = new RegExp(`--${name}:\\s*([^;]+);`, 'g')
  const out = []
  let m
  while ((m = re.exec(css))) out.push(m[1].trim())
  return out
}

const mode = process.argv[2]
if (mode === 'cls') {
  for (const c of process.argv.slice(3)) {
    const s = idx.get(c)
    console.log(c.padEnd(22), s ? [...s].join(' , ') : '(none)')
  }
} else if (mode === 'tok') {
  for (const t of process.argv.slice(3)) {
    const v = tokenVals(t)
    console.log(t.padEnd(44), v.length ? v.join('  ||  ') : '(NOT FOUND)')
  }
} else if (mode === 'tokscan') {
  const re = /--(hf-[\w-]*-(?:rgb|hex)):/g
  const set = new Set()
  let m
  while ((m = re.exec(css))) set.add(m[1])
  console.log([...set].sort().join('\n'))
}
