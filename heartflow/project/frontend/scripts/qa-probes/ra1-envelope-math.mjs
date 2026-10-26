// ============================================================
// RA1 量化脚本：estimateEnvelopeLen 投影 vs 真实 AES-GCM 信封长度
// ------------------------------------------------------------
// 目的：给「加密态会不会越过 localStorage 真实墙」一个**可复核的数值**，
//       不靠口算。纯 node 运行（node 22 自带 globalThis.crypto.subtle）。
//   node scripts/qa-probes/ra1-envelope-math.mjs
// ============================================================

const SALT_BYTES = 16
const IV_BYTES = 12
const TAG_BYTES = 16

const b64 = (bytes) => Buffer.from(bytes).toString('base64')
const b64Len = (byteLen) => Math.ceil(byteLen / 3) * 4

/** 源码 estimateEnvelopeLen 的同构重实现（入参 = JS 字符串长度） */
function srcEst(n) {
  const perPayload = (x) => Math.ceil((x + 16) / 3) * 4 + 24 + 16 + 30
  return 2 * perPayload(n) + 40
}
/** QA 独立推导（JSON 包裹口径按字面计数：payload 35 / 信封 35） */
function qaEst(n) {
  const perPayload = (x) => Math.ceil((x + 16) / 3) * 4 + 24 + 16 + 35
  return 2 * perPayload(n) + 35
}

async function realEnvelope(plaintext) {
  const pw = 'qa-pass'
  const data = new TextEncoder().encode(plaintext)
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.padEnd(32, '0')).slice(0, 32), 'AES-GCM', false, ['encrypt'])
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, raw, data)
  const payload = { v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)) }
  const env = { __hf_enc: 1, primary: payload, device: payload }
  return JSON.stringify(env).length
}

const utf8Len = (s) => new TextEncoder().encode(s).length

console.log('===== 1. 投影 vs 真实信封（纯 ASCII，base64 图片的真实配比）=====')
console.log('n(明文字符)  srcEst     qaEst      real       real/srcEst')
for (const n of [1_000, 20_000, 100_000, 500_000, 1_000_000]) {
  const pt = 'A'.repeat(n)
  const real = await realEnvelope(pt)
  console.log(
    String(n).padStart(10),
    String(srcEst(n)).padStart(10),
    String(qaEst(n)).padStart(10),
    String(real).padStart(10),
    (real / srcEst(n)).toFixed(6).padStart(12),
  )
}

console.log('\n===== 2. 非 ASCII：投影按「JS 码元」计，AES 按「UTF-8 字节」加密 ⇒ 低估 =====')
for (const [label, s] of [
  ['中文 10k 字', '照'.repeat(10_000)],
  ['emoji 2.5k 个', '🌞'.repeat(2_500)],
]) {
  const real = await realEnvelope(s)
  const byChars = srcEst(s.length)
  const byBytes = srcEst(utf8Len(s))
  console.log(
    label.padEnd(14),
    '码元=' + String(s.length).padStart(6),
    'utf8=' + String(utf8Len(s)).padStart(7),
    'real=' + String(real).padStart(8),
    'real/srcEst(码元)=' + (real / byChars).toFixed(3),
    'real/srcEst(字节)=' + (real / byBytes).toFixed(4),
  )
}

console.log('\n===== 3. 真实配比稀释度（200KB base64 图 + N 字中文说明）=====')
for (const cn of [0, 200, 2_000, 20_000]) {
  const pt = JSON.stringify({ images: ['A'.repeat(200_000)], captions: ['照'.repeat(cn)] })
  const real = await realEnvelope(pt)
  const est = srcEst(pt.length)
  console.log(
    ('中文' + cn + '字').padEnd(12),
    'real=' + String(real).padStart(8),
    'est=' + String(est).padStart(8),
    '低估=' + (((real - est) / real) * 100).toFixed(3) + '%',
  )
}

console.log('\n===== 4. 天花板换算 =====')
const LIM = 4_200_000
const slope = 8 / 3
// srcEst(n) ≈ (8/3)n + CONST；CONST = 2*(24+16+30) + 40 + (8/3)*16
const CONST = 2 * (24 + 16 + 30) + 40 + slope * 16
const encPlainCeiling = (LIM - CONST) / slope
console.log('仿射常数 CONST(src 口径) =', CONST.toFixed(2))
console.log('明文态：允许落盘明文           <=', LIM, '字符')
console.log('加密态：允许落盘信封           <=', LIM, '字符  ← 与明文态**同单位同量级**')
console.log('加密态：折算出的明文天花板     <=', Math.round(encPlainCeiling), '字符')
console.log('加密态/明文态 明文容量比        =', (LIM / encPlainCeiling).toFixed(4), '(≈ 8/3 =', (8 / 3).toFixed(4), ')')

console.log('\n===== 5. 修复方向：旧公式 vs 新公式（设 total = 写入前真实信封长度）=====')
const prev = 1_500_000
const next = 1_650_000
const total = srcEst(prev)
const oldV = total - prev + next
const newV = total - srcEst(prev) + srcEst(next)
console.log('prev(明文)  =', prev, ' next(明文) =', next, ' total(信封) =', total)
console.log('旧式 total-prev+next           =', oldV, oldV <= LIM ? '⇒ 放行' : '⇒ 拒绝')
console.log('新式 total-est(prev)+est(next) =', newV, newV <= LIM ? '⇒ 放行' : '⇒ 拒绝')
console.log('真实写入后信封 estEnv(next)    =', srcEst(next), srcEst(next) <= LIM ? '⇒ 未越界' : '⇒ 已越界')
console.log('⇒ 旧式比真实值低估', srcEst(next) - oldV, '字符（=', (srcEst(next) - oldV).toLocaleString(), '）')
console.log('⇒ 新式值 - 旧式值 =', newV - oldV, '（正数 ⇒ 修复是**收紧**，绝无放宽过度）')
