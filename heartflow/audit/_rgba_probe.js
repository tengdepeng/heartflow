#!/usr/bin/env node
/**
 * 第十二波探针：改写前先单测正则与关键函数。
 * 教训（第七波）：正则写错会静默损坏标识符（如 [\\w-] 把 release 里的 ease 当关键字）。
 * 本探针固化 14 个用例，任何一项失败都不得执行全树改写。
 */
const M = require('./rewrite-rgba-base-tokens.cjs')

let pass = 0, fail = 0
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✅ ' + name) }
  else { fail++; console.log('  ❌ ' + name + (extra ? '  → ' + extra : '')) }
}

console.log('=== 探针：可用令牌 ===')
console.log('  RGB_MAP:', [...M.RGB_MAP.entries()].map(([k, v]) => `${k}=${v.token}`).join(' | '))
console.log('  浅底重定义已排除:', M.excluded.join(', ') || '无')
console.log('  数据色冲突屏蔽:', [...M.BLOCKED].join(', ') || '无')
ok('令牌数 >= 4', M.RGB_MAP.size >= 4)
ok('--text-medium-rgb 已被排除（浅底翻转）', M.excluded.includes('--text-medium-rgb'))
ok('232,224,216 → --text-primary-rgb（取首个命中）',
   (M.RGB_MAP.get('232,224,216') || {}).token === '--text-primary-rgb')
ok('无数据色交叉冲突', M.BLOCKED.size === 0)

console.log('\n=== 探针：RGBA_RE ===')
const re = M.RGBA_RE
function first(s) { re.lastIndex = 0; const m = re.exec(s); return m ? m.slice(1) : null }
ok('带空格 rgba(232, 224, 216, 0.55)', JSON.stringify(first('color: rgba(232, 224, 216, 0.55);')) === '["232","224","216","0.55"]',
   JSON.stringify(first('color: rgba(232, 224, 216, 0.55);')))
ok('无空格 rgba(232,224,216,.55)', JSON.stringify(first('rgba(232,224,216,.55)')) === '["232","224","216",".55"]',
   JSON.stringify(first('rgba(232,224,216,.55)')))
ok('百分比 alpha', JSON.stringify(first('rgba(13,11,9,85%)')) === '["13","11","9","85%"]')
ok('已是令牌的 rgba(var(--accent-rgb), 0.5) 不匹配（幂等）', first('rgba(var(--accent-rgb), 0.5)') === null)
ok('rgb() 三参不匹配（本波只处理带 alpha）', first('rgb(232,224,216)') === null)

console.log('\n=== 探针：enclosingVarName（自引用检测）===')
const evn = M.enclosingVarName
ok('普通声明 → null', evn('background: rgba(232,224,216,0.55)') === null, String(evn('background: rgba(232,224,216,0.55)')))
ok('fallback 内 → 返回首参名 --border-color',
   evn('border: 1px solid var(--border-color, rgba(255') === '--border-color',
   String(evn('border: 1px solid var(--border-color, rgba(255')))
ok('嵌套自身 → 返回 --text-primary-rgb',
   evn('color: var(--text-primary-rgb, rgba(232') === '--text-primary-rgb',
   String(evn('color: var(--text-primary-rgb, rgba(232')))
ok('rgba 自身的 ( 不被误判为 var(', evn('x: rgba(232,224,216,') === null, String(evn('x: rgba(232,224,216,')))

console.log('\n=== 探针：mapLine 端到端 ===')
const ml = M.mapLine
ok('基色替换 + alpha 保留',
   ml('background: rgba(232, 224, 216, 0.55);').line === 'background: rgba(var(--text-primary-rgb), 0.55);',
   ml('background: rgba(232, 224, 216, 0.55);').line)
ok('fallback 内可替换（非自引用）',
   ml('border: 1px solid var(--border-color, rgba(232,224,216,0.55));').line
     === 'border: 1px solid var(--border-color, rgba(var(--text-primary-rgb), 0.55));',
   ml('border: 1px solid var(--border-color, rgba(232,224,216,0.55));').line)
ok('自引用跳过（不产生 var(--x, var(--x))）',
   ml('color: var(--text-primary-rgb, rgba(232,224,216,0.5));').line
     === 'color: var(--text-primary-rgb, rgba(232,224,216,0.5));',
   ml('color: var(--text-primary-rgb, rgba(232,224,216,0.5));').line)
ok('box-shadow 行整行跳过', ml('box-shadow: 0 4px 20px rgba(0,0,0,0.4);').line === 'box-shadow: 0 4px 20px rgba(0,0,0,0.4);')
ok('非令牌基色不动', ml('background: rgba(232,192,96,0.2);').line === 'background: rgba(232,192,96,0.2);')
ok('一行多处都替换',
   ml('a{color:rgba(212,165,116,.3);border-color:rgba(212,165,116,.12)}').line
     === 'a{color:rgba(var(--accent-rgb), .3);border-color:rgba(var(--accent-rgb), .12)}',
   ml('a{color:rgba(212,165,116,.3);border-color:rgba(212,165,116,.12)}').line)

console.log(`\n=== 探针结果：${pass} 通过 / ${fail} 失败 ===`)
process.exit(fail === 0 ? 0 : 1)
