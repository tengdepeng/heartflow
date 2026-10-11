// ============================================================
// 古典语引 · 梵语连声(sandhi)子系统（波次②脚手架 + 首切）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次② 多语言扩展的梵语底层引擎。
// 纯函数、零副作用、零网络；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 连声是确定性语法规则（非「编的词形」），与拉丁后缀表同性质，实装权威规则；但为控范围与准确度，本文件仅做：
//   (A) 外部元音连声（词末元音 + 词首元音）——覆盖 同元音延长 / a+元音→e·o·ar·al / i·u·ṛ 遇元音→y·v·r 滑音 / e·ai·o·au 遇 a→aya·āya·ava·āva；
//   (B) visarga(ḥ) 遇元音→r；
//   (C) 外部辅音连声（词末辅音 + 词首辅音，权威子集）——
//         t/th/d/dh 依初辅音类别同化（腭音→c/ch/j/jh，卷舌→ṭ/ṭh/ḍ/ḍh；齿/唇/软腭保持原终辅音 t+t→tt·t+p→tp·t+k→tk）；
//         n 腭→ñ·卷舌→ṇ（其余保持 n）；s 腭→ś·卷舌→ṣ（其余保持 s）；m 遇任意辅音→ṃ(anusvara)。
// DEFER（连声子系统后续子切片）：visarga 遇辅音 / 词内(形态)连声 / 天城体(Devanagari)变体 / IAST↔天城体映射。
//   注：辅音连声仅实装高频权威子集（止/齿/卷舌/腭/唇 五类 + m→ṃ）；k/ḍ 例外、半元音(y/r/l/v)、h、ḥ 末词等复杂情形留 DEFER，不编造。
//   注：希腊语无连声（仅变音拼写），本子系统仅服务梵语。
// ============================================================

/** 梵语元音集合（IAST 罗马化）：a ā i ī u ū ṛ ṝ ḷ e ai o au（ḹ 极罕，遇同元音延长按 ḷ→ḹ 处理） */
export const SA_VOWELS: ReadonlySet<string> = new Set([
  'a', 'ā', 'i', 'ī', 'u', 'ū', 'ṛ', 'ṝ', 'ḷ', 'e', 'ai', 'o', 'au',
])

/** 同类元音（含长短配）的根：用于判定「是否同类」并取长音；e/ai/o/au 无短配，归自身 */
const VOWEL_PAIR_BASE: Record<string, string> = {
  a: 'a', ā: 'a', i: 'i', ī: 'i', u: 'u', ū: 'u', ṛ: 'ṛ', ṝ: 'ṛ', ḷ: 'ḷ', ḹ: 'ḷ',
}
/** 同类元音（含短长配）合并后的长音 */
const LIKE_LONG: Record<string, string> = {
  a: 'ā', ā: 'ā', i: 'ī', ī: 'ī', u: 'ū', ū: 'ū', ṛ: 'ṝ', ṝ: 'ṝ', ḷ: 'ḹ', ḹ: 'ḹ',
}

/** 滑音(y/v/r)之后，被吞并的初元音按其原样保留（a→a，遇 y/v/r 后 a 不延长；ā→ā） */
const AFTER_GLIDE: Record<string, string> = {
  a: 'a', ā: 'ā', i: 'i', ī: 'ī', u: 'u', ū: 'ū', ṛ: 'ṛ', ṝ: 'ṝ', ḷ: 'ḷ',
  e: 'e', ai: 'ai', o: 'o', au: 'au',
}

/**
 * IAST 分词：把 ai/au 这两个双码点双元音当作「一个元音 token」，其余逐字符。
 * 例：'hai' → ['h','ai']；'nau' → ['n','au']；'deva' → ['d','e','v','a']。
 * 连声子系统目前仅关注元音边界，不处理鼻化符(ṃ/ṁ)等更细标记。
 */
function saTokens(s: string): string[] {
  const out: string[] = []
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === 'a' && (s[i + 1] === 'i' || s[i + 1] === 'u')) {
      out.push(c + s[i + 1])
      i++
    } else {
      out.push(c)
    }
  }
  return out
}

/**
 * 辅音类别（依发音部位 = varga/place），用于判定「初辅音触发终辅音同化到哪个类别」。
 * 仅建模止/齿/卷舌/腭/唇 五类 + sibilant 各自归属；半元音(y/r/l/v)、h、ḥ 等不在表中 → DEFER。
 * 注：m 归入唇类（唇鼻音），但 m 作终辅音时统一处理为 anusvara（见 consonantSandhiFinal）。
 */
const SA_CONS_CLASS: Readonly<Record<string, 'palatal' | 'retroflex' | 'dental' | 'labial' | 'velar'>> = {
  // 腭音（ca-varga + 腭咝音）
  c: 'palatal', ch: 'palatal', j: 'palatal', jh: 'palatal', ñ: 'palatal', ś: 'palatal',
  // 卷舌音（ṭa-varga + 卷舌咝音）
  ṭ: 'retroflex', ṭh: 'retroflex', ḍ: 'retroflex', ḍh: 'retroflex', ṇ: 'retroflex', ṣ: 'retroflex',
  // 齿音（ta-varga + 齿咝音）
  t: 'dental', th: 'dental', d: 'dental', dh: 'dental', n: 'dental', s: 'dental',
  // 唇音（pa-varga）
  p: 'labial', ph: 'labial', b: 'labial', bh: 'labial', m: 'labial',
  // 软腭音（ka-varga）
  k: 'velar', kh: 'velar', g: 'velar', gh: 'velar', ṅ: 'velar',
}

/** 终辅音 t/th/d/dh 依初辅音类别的同化映射（腭/卷舌走同化；齿/唇/软腭保持原终辅音） */
const T_DH_SET: Readonly<Record<string, string>> = { t: 't', th: 'th', d: 'd', dh: 'dh' }
const T_DH_TO_PALATAL: Readonly<Record<string, string>> = { t: 'c', th: 'ch', d: 'j', dh: 'jh' }
const T_DH_TO_RETROFLEX: Readonly<Record<string, string>> = { t: 'ṭ', th: 'ṭh', d: 'ḍ', dh: 'ḍh' }

/**
 * 辅音连声核心：终辅音 fin × 初辅音 init → 同化后的终辅音；无适用规则（DEFER）返回 null。
 * 仅实装权威子集（Pāṇinian 外部辅音连声 sthāne'ntaḥ 的高频情形）：
 *  - 终 m → ṃ（anusvara，遇任意辅音）；
 *  - 终 t/th/d/dh → 腭音同化为 c/ch/j/jh；卷舌同化为 ṭ/ṭh/ḍ/ḍh；齿/唇/软腭保持原终辅音（t+t→tt、t+p→tp、t+k→tk）；
 *  - 终 n → 腭 ñ / 卷舌 ṇ（其余保持 n）；
 *  - 终 s → 腭 ś / 卷舌 ṣ（其余保持 s）。
 * 其余终辅音（k/ḍ/g/gh/ṅ/ṇ 等）或初辅音不在五类表中（半元音/h/ḥ）→ 返回 null（DEFER，不编造）。
 */
function consonantSandhiFinal(fin: string, init: string): string | null {
  const ic = SA_CONS_CLASS[init]
  if (ic === undefined) return null // 初辅音不在已建模类别（半元音/h/ḥ 等）→ DEFER
  // 终辅音 m → anusvara（遇任意辅音）
  if (fin === 'm') return 'ṃ'
  // 终辅音 t/th/d/dh
  if (fin in T_DH_SET) {
    if (ic === 'palatal') return T_DH_TO_PALATAL[fin]
    if (ic === 'retroflex') return T_DH_TO_RETROFLEX[fin]
    return fin // 齿/唇/软腭：保持原终辅音（t+t→tt、t+p→tp、t+k→tk）
  }
  // 终辅音 n
  if (fin === 'n') {
    if (ic === 'palatal') return 'ñ'
    if (ic === 'retroflex') return 'ṇ'
    return fin // 齿/唇/软腭：保持 n
  }
  // 终辅音 s
  if (fin === 's') {
    if (ic === 'palatal') return 'ś'
    if (ic === 'retroflex') return 'ṣ'
    return fin // 齿/唇/软腭：保持 s
  }
  return null // 其余终辅音（k/ḍ/g/gh/ṅ 等）→ DEFER
}

/**
 * 外部辅音连声（词末辅音 × 词首辅音）。返回合并后的连声串；无适用规则（含 DEFER 区间）返回 null（hiatus / 留待后续子切片）。
 *
 * 边界判定：左词末 token 必须是非元音、非 ḥ 的辅音；右词首 token 必须是辅音（右词首元音由元音/visarga 连声处理）。
 * 纯函数、零副作用、零网络。
 */
export function sanskritConsonantSandhiCore(left: string, right: string): string | null {
  const L = left.trim()
  const R = right.trim()
  if (L.length === 0 || R.length === 0) return null
  const lt = saTokens(L)
  const rt = saTokens(R)
  // 左词末 token 必须是非元音、非 visarga 的辅音
  let li = -1
  for (let i = lt.length - 1; i >= 0; i--) {
    const tok = lt[i]
    if (!SA_VOWELS.has(tok) && tok !== 'ḥ') { li = i; break }
  }
  if (li === -1 || li !== lt.length - 1) return null
  // 右词首 token 必须是辅音（元音/ḥ 由其它分支处理）
  if (SA_VOWELS.has(rt[0]) || rt[0] === 'ḥ') return null
  const merged = consonantSandhiFinal(lt[li], rt[0])
  if (merged === null) return null
  // 终辅音同化为 merged，首辅音(rt[0])保留——故左词去掉原终辅音后接 merged，再整体拼接完整右词
  lt[li] = merged
  return lt.join('') + R.replace(/\s+/g, '')
}

/** 外部辅音连声（友好封装）：有规则则连写；无规则（hiatus / DEFER）则两词以空格分隔返回。 */
export function sanskritConsonantSandhi(left: string, right: string): string {
  return sanskritConsonantSandhiCore(left, right) ?? `${left.trim()} ${right.trim()}`
}

/**
 * 元音连声核心：词末元音 token fin × 词首元音 token init → 合并后的边界串；无适用规则（含 DEFER 区间）返回 null。
 * 规则依据 Whitney §§23–26 / Pāṇinian 外部连声：
 *  - 同类元音（含短长配）合并为长：a/ā·a/ā→ā，i/ī·i/ī→ī，u/ū·u/ū→ū，ṛ/ṝ·ṛ/ṝ→ṝ，ḷ/ḹ·ḷ/ḹ→ḹ
 *  - a/ā + i·ī → e；+ u·ū → o；+ ṛ·ṝ → ar；+ ḷ → al
 *  - i·ī / u·ū / ṛ·ṝ + 任意元音 → y/v/r 滑音 + 初元音（原样）
 *  - e·ai + a·ā → aya·āya；o·au + a·ā → ava·āva
 *  DEFER：a + e/o/ai/au；e·ai·o·au + 非 a 元音；双元音自相同（ai·ai 等）。
 */
function sandhiVowelFinal(fin: string, init: string): string | null {
  // 1. 同类元音（含短长配）合并为长
  const bf = VOWEL_PAIR_BASE[fin]
  const bi = VOWEL_PAIR_BASE[init]
  if (bf && bi && bf === bi) return LIKE_LONG[fin]
  // 2. a/ā + 元音
  if (fin === 'a' || fin === 'ā') {
    if (init === 'i' || init === 'ī') return 'e'
    if (init === 'u' || init === 'ū') return 'o'
    if (init === 'ṛ' || init === 'ṝ') return 'ar'
    if (init === 'ḷ') return 'al'
    return null // DEFER: a + e/o/ai/au
  }
  // 3. i/ī · u/ū · ṛ/ṝ + 任意元音 → 滑音 + 初元音
  if (fin === 'i' || fin === 'ī') {
    return AFTER_GLIDE[init] !== undefined ? 'y' + AFTER_GLIDE[init] : null
  }
  if (fin === 'u' || fin === 'ū') {
    return AFTER_GLIDE[init] !== undefined ? 'v' + AFTER_GLIDE[init] : null
  }
  if (fin === 'ṛ' || fin === 'ṝ') {
    return AFTER_GLIDE[init] !== undefined ? 'r' + AFTER_GLIDE[init] : null
  }
  // 4. e/ai + a·ā → aya/āya；o/au + a·ā → ava/āva
  if ((fin === 'e' || fin === 'ai') && (init === 'a' || init === 'ā')) return fin === 'e' ? 'aya' : 'āya'
  if ((fin === 'o' || fin === 'au') && (init === 'a' || init === 'ā')) return fin === 'o' ? 'ava' : 'āva'
  return null // DEFER: e/ai/o/au + 非 a 元音；双元音自相同
}

/**
 * 外部元音连声（词末元音 × 词首元音）。返回合并后的连声串；无适用规则（含 DEFER 区间 / 无元音边界）返回 null（表示 hiatus 或留待后续子切片）。
 *
 * 边界判定严格按「真实词末音 / 词首音」（ai/au 作为整体 token 参与判定，避免被拆成 a+i / a+u 误判）：
 *  - 左词的「最后一个 token」必须是元音（即词以元音结尾；否则词末是辅音或 visarga(ḥ)，应交由辅音连声 / visarga 连声处理）。
 *    例：tataḥ 的末 token 是 ḥ（非元音），不会在此被误判为元音结尾，从而正确留给 visarga 分支。
 *  - 右词的「第一个 token」必须是元音（即词以元音开头；否则词首是辅音，属辅音连声 DEFER 区间）。
 * 纯函数、零副作用、零网络。
 */
export function sanskritVowelSandhiCore(left: string, right: string): string | null {
  const L = left.trim()
  const R = right.trim()
  if (L.length === 0 || R.length === 0) return null
  const lt = saTokens(L)
  const rt = saTokens(R)
  // 左词末 token 必须为元音（即词以元音结尾）
  let li = -1
  for (let i = lt.length - 1; i >= 0; i--) if (SA_VOWELS.has(lt[i])) { li = i; break }
  if (li === -1 || li !== lt.length - 1) return null
  // 右词首 token 必须为元音（即词以元音开头）
  if (!SA_VOWELS.has(rt[0])) return null
  const combined = sandhiVowelFinal(lt[li], rt[0])
  if (combined === null) return null
  lt[li] = combined
  return lt.concat(rt.slice(1)).join('').replace(/\s+/g, '')
}

/**
 * 外部元音连声（友好封装）：有规则则连写；无规则（hiatus / DEFER）则两词以空格分隔返回。
 */
export function sanskritVowelSandhi(left: string, right: string): string {
  return sanskritVowelSandhiCore(left, right) ?? `${left.trim()} ${right.trim()}`
}

/**
 * visarga(ḥ) 遇元音 → r（ḥ + 元音 → r + 元音）。词末非 ḥ、或词首非元音（DEFER 区间）返回 null。
 */
export function sanskritVisargaSandhiCore(left: string, right: string): string | null {
  const L = left.trim()
  const R = right.trim()
  if (!L.endsWith('ḥ')) return null
  if (R.length === 0 || !SA_VOWELS.has(saTokens(R)[0])) return null // 右词首 token 须为元音；DEFER: visarga + 辅音
  return L.slice(0, L.length - 1) + 'r' + R
}

/** visarga 连声（友好封装）：有规则则连写；否则空格分隔返回。 */
export function sanskritVisargaSandhi(left: string, right: string): string {
  return sanskritVisargaSandhiCore(left, right) ?? `${left.trim()} ${right.trim()}`
}

/**
 * 外部连声总入口：先试元音连声，再试 visarga 连声，再试辅音连声；皆不适用则 hiatus（空格分隔）。
 * 调用方可据返回是否含空格判断「是否发生了连声」。
 */
export function sanskritExternalSandhi(left: string, right: string): string {
  const v = sanskritVowelSandhiCore(left, right)
  if (v !== null) return v
  const h = sanskritVisargaSandhiCore(left, right)
  if (h !== null) return h
  const c = sanskritConsonantSandhiCore(left, right)
  if (c !== null) return c
  return `${left.trim()} ${right.trim()}`
}
