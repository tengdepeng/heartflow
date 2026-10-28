/**
 * 第24批 codemod：修复「--text 令牌从未定义 ⇒ var(--text, #e8ece4) fallback 恒生效、浅底不翻转」
 *
 * 范式（值守恒）：
 *   根类注入   --text: #e8ece4;            // 与受影响处 fallback 同值 ⇒ 深底零变化
 *   文件末尾追加 [data-bg="light"] .根 { --text: <深墨>; }  // 仅浅底翻深
 *
 * 仅处理 fallback 单一为 #e8ece4 的文件（多值文件不在此批，避免破坏深底）。
 */
const fs = require('node:fs')

const TARGETS = [
  { file: 'src/components/body-wisdom/MedicinalDietPanel.vue', root: '.mdp' },
  { file: 'src/components/body-wisdom/SolarTermPanel.vue', root: '.stp' },
  { file: 'src/components/MeridianVisualizationPanel.vue', root: '.mvp' },
  { file: 'src/components/ConstitutionTrendPanel.vue', root: '.ctp' },
]

const DEEP_INK = '#e8ece4'
const LIGHT_INK = '#2b2723'

let changed = 0
for (const t of TARGETS) {
  if (!fs.existsSync(t.file)) { console.log(`SKIP(missing): ${t.file}`); continue }
  let src = fs.readFileSync(t.file, 'utf8')

  // 安全阀：本文件内 var(--text, 的 fallback 必须全为 #e8ece4，否则跳过（防破坏深底其它语义）
  const fbs = [...src.matchAll(/var\(--text,\s*([^)]*)\)/g)].map((m) => m[1].trim())
  const uniq = [...new Set(fbs)]
  if (uniq.length !== 1 || uniq[0] !== DEEP_INK) {
    console.log(`SKIP(fallback not uniform ${JSON.stringify(uniq)}): ${t.file}`)
    continue
  }

  // 1) 根类注入 --text（放在根规则块的开头花括号后）
  const rootRe = new RegExp(`(^|\\n)(\\${t.root}\\s*\\{)`, 'm')
  const m = src.match(rootRe)
  if (!m) { console.log(`SKIP(no root rule): ${t.file}`); continue }
  if (/--text:/.test(src)) { console.log(`SKIP(--text already defined): ${t.file}`); continue }
  src = src.replace(rootRe, (_s, pre, rule) => `${pre}${rule}\n  --text: ${DEEP_INK};`)

  // 2) 末尾追加浅底翻转块（Vue scoped 下祖先 [data-bg] 有效）
  src = src.replace(/\s*$/, '\n')
  src += `
/* W2 第24批：--text 令牌此前从未定义 ⇒ var(--text, ${DEEP_INK}) fallback 恒生效、浅底不翻转。
   根类补定义（深底值与 fallback 一致，值守恒），浅底翻深墨。 */
[data-bg="light"] ${t.root} {
  --text: ${LIGHT_INK};
}
`
  fs.writeFileSync(t.file, src)
  changed++
  console.log(`OK(${fbs.length} 处受益): ${t.file}  root=${t.root}`)
}
console.log(`\nDONE changed=${changed}/${TARGETS.length}`)
