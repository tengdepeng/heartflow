// 根因确认：JS 正则字面量中 [\\w-] 与 [\w-] 的语义差异
// 本文件由 Write 工具直写，不经 shell 引号处理，字节可考。
const OLD_LITERAL = /(?<![\\w-])(ease-in-out|ease-in|ease-out|ease|linear)(?![\\w-])/g; // 文件里原本的写法（双反斜杠）
const NEW_LITERAL = /(?<![a-zA-Z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![a-zA-Z0-9_-])/g; // 修复后写法

// 证明 [\\w-] 的真实语义：只含 反斜杠 / w / 减号
console.log('[\\\\w-] 匹配 "l" ?', /[\\w-]/.test('l'))
console.log('[\\\\w-] 匹配 "w" ?', /[\\w-]/.test('w'))
console.log('[\\\\w-] 匹配 "-" ?', /[\\w-]/.test('-'))
console.log('[\\\\w-] 匹配 "\\\\" ?', /[\\w-]/.test('\\'))
console.log('---- 正确写法 [\\w-] 语义（单词字符或连字符）----')
console.log('[\\w-] 匹配 "l" ?', /[\w-]/.test('l'))
console.log('[\\w-] 匹配 "w" ?', /[\w-]/.test('w'))
console.log('[\\w-] 匹配 "-" ?', /[\w-]/.test('-'))

const cases = [
  ['transition: all 0.3s ease;', 1],
  ['.cstp-release {', 0],
  ['.dcp-act--release:hover {', 0],
  ['.rw-alloc-increase {', 0],
  ['.gov-released .x {', 0],
  ['animation: x 3s ease-in-out infinite;', 1],
  ['transition: all 0.3s linear;', 1],
]

console.log('\n用例'.padEnd(6), '原写法(双反斜杠)'.padEnd(22), '修复后写法')
let oldBad = 0
for (const [s, want] of cases) {
  const o = (s.match(OLD_LITERAL) || []).length
  const n = (s.match(NEW_LITERAL) || []).length
  if (o !== want) oldBad++
  console.log(
    (n === want ? 'PASS' : 'FAIL') + '  ' + String(s).padEnd(40),
    'old=' + o + '(want ' + want + ')' + (o === want ? ' ok' : ' ← 误伤'),
    ' new=' + n + (n === want ? ' ok' : ' WRONG')
  )
}
console.log('\n原写法误伤用例数: ' + oldBad + ' / ' + cases.length)
console.log('结论：文件里原为 [\\\\w-]（双反斜杠）→ 类中含字面量反斜杠，故 "release" 的 "ease" 前是 "l" 不被排除 → 误伤。')
