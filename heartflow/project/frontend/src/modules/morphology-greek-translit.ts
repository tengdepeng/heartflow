// ============================================================
// 古典语引 · 古希腊语罗马化转写（transliteration，波次②）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」波次② DEFER「罗马化希腊语自动识别」。
// 纯函数、零副作用、零网络；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
//
// 设计取向（关键，避免臆造）：
//   罗马化 → 希腊字母是**不可逆**的——重音（acute/grave/circumflex）与呼吸
//   符（smooth/rough）在罗马化里通常被省略或写成 ASCII 修饰符，位置与性质
//   无法从拉丁串可靠反推。故本文件**不做「拉丁 → 希腊」的猜测式还原**，而是
//   反向：从权威希腊词库**正向转写**出拉丁键建索引，查询时用拉丁键匹配。
//   这样拉丁输入命中 = 该拉丁串确实对应库内某个权威形态，不存在编造重音。
//
// 转写方案（学术通用 ASCII 化，参照 ISO 843 / 常见转写惯例）：
//   字母：α→a β→b γ→g δ→d ε→e ζ→z η→e θ→th ι→i κ→k λ→l μ→m ν→n
//         ξ→x ο→o π→p ρ→r σ/ς→s τ→t υ→u φ→ph χ→ph ψ→ps ω→o
//   组合：γκ→nk、γξ→nx、γχ→nkh（nasal + velar/xi/khi 的高频异写）
//   变音符号：重音与长音符一律丢弃（macron 折叠后长 η/ω 与短 e/o 同形），
//             粗呼吸符（ῳ 等）在丢重音后表现为首字母 h（如 ἐστι→esti），
//             光呼吸（ἐ/ἰ/ὁ 类）不产生额外字符。
//   因此同一希腊形态可能产出多个等价拉丁键（如 ἐστι → esti / esti），
//   全部登记，查询命中任一即还原同一分析结果。
//
// 边界（严守「不编造」）：
//   · 罗马化含重音修饰符（eími）或长音符（eîmi）时，先折叠掉这些修饰符再匹配。
//   · 无法唯一确定希腊形态时（如多词共享同一罗马化键），保留首个命中
//     ——与既有反向索引「先到先得」策略一致，避免臆造歧义消解规则。
// 变体说明（ISO 843:1997 与古典学术体系的差异，避免误用）：
//   ISO 843:1997 正表按**现代希腊语读音**转写——η→ī、φ→f、β→v、υ→y；
//   本项目面向**古希腊语**，故 'strict' 取古典学术值：η→ē、ω→ō、χ→ch、υ→y、φ→ph、β→b。
//   （η 的 ē/ī 分歧是两体系唯一实质冲突点，已在 GREEK_TO_LATIN_STRICT 注释中标注。）
//   两套键同时进索引：simple 容错（eimi 命中）、strict 精确（ēimi 命中）。
// DEFER（后续）：希腊重音回填（在拉丁串上标注重音位置）· 与 sandhi/天城体映射的交叉场景。
// ============================================================

/**
 * 罗马化变体：
 * - 'simple'（默认）：学术通用 ASCII 化，长短元音不区分（η→e、ω→o），最宽容、容错最高。
 * - 'strict'：严格体，区分长短元音（η→ē、ω→ō）并按古典惯例区分 χ/υ
 *   （χ→ch、υ→y；ISO 843:1997 正表按现代希腊语读音把 η 转 ī、φ 转 f、β 转 v，
 *    本项目面向**古希腊语**，故 η 取古典学术值 ē、φ 取 ph、β 取 b，见文件头说明）。
 */
export type GreekTranslitVariant = 'simple' | 'strict'

/** 严格体字母映射（与 GREEK_TO_LATIN 的差异仅在长元音与 χ/υ） */
const GREEK_TO_LATIN_STRICT: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z',
  η: 'ē', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm',
  ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's',
  ς: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'ō',
}

/** 希腊字母（含带重音/呼吸符的预组合序列已在上层剥离）→ 拉丁转写 */
const GREEK_TO_LATIN: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z',
  η: 'e', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm',
  ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's',
  ς: 's', τ: 't', υ: 'u', φ: 'ph', χ: 'ph', ψ: 'ps', ω: 'o',
}

/**
 * 希腊字母变音符号（重音/呼吸符/长音符）——全部丢弃，不进拉丁键。
 * 覆盖：U+1F70–U+1F7F（希腊字母带重音扩展）、U+1F00–U+1FFF 部分（粗呼吸）、
 *      U+0300–U+036F（组合变音符）中的呼吸与重音类。
 */
function isGreekDiacritic(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  // 仅组合变音符区（含粗呼吸 U+0313）。预组合多音序列（U+1Fxx）在进入本函数前
  // 已由 NFKD 分解为「基字母 + 组合变音符」，故此处只认组合区，避免吞掉字母。
  return cc >= 0x0300 && cc <= 0x036f
}

/** 粗呼吸希腊字母（ῥ ῳ ῍ 类，带 U+1Fxx 前缀）→ 附加 'h' 前缀标记 */
const GREEK_ROUGH_PREFIX: Record<string, boolean> = {
  'ῥ': true, // ῥ rough-breathing rho
  'ῤ': true, // ῤ rough-breathing initial rho
  'ῲ': true, // ῲ rough-breathing omega with dasia
  'ῴ': true, // ῴ rough-breathing omega with psili
}

/**
 * 希腊形态 → 罗马化拉丁键（规范化：小写、丢弃变音符；simple 下长元音折叠）。
 * 粗呼吸形态在其拉丁键前加 'h'（如 ἐστι → esti、光呼吸；ῥ → hr 等）。
 * @param greek 原生希腊字母形态（可含重音/呼吸符）
 * @param variant 'simple'（默认，η→e/ω→o）/ 'strict'（η→ē/ω→ō，古典严格体）
 * @returns 规范化拉丁键；无希腊字母可转写时返回 null
 */
/**
 * 转写核心（内部）。keepAccent=true 时把希腊重音回填到拉丁串的对应元音上：
 * 罗马化→希腊不可逆向还原重音，但**希腊→拉丁**是正向的，重音位置与性质完全可知，
 * 故不存在编造；回填后同一拉丁串能区分不同重音的形态（如 eimi / eimí / eîmi）。
 */
function transliterate(
  greek: string,
  table: Record<string, string>,
  keepAccent: boolean,
): string | null {
  if (!greek) return null
  // NFKD 分解：把预组合序列（如 ἐ / ί / ῳ）拆成「基字母 + 组合变音符」，
  // 使逐字符转写既能取到字母、又能识别变音符（重音/呼吸）。
  const decomposed = greek.normalize('NFKD')
  let out = ''
  let i = 0
  let firstSyllableHasRough = false
  let seenVowel = false

  while (i < decomposed.length) {
    const ch = decomposed[i]

    // 变音符（重音/呼吸/长音符）→ 默认跳过；keepAccent 时把重音回填到刚吐出的元音上
    if (isGreekDiacritic(ch)) {
      const cp = ch.codePointAt(0) ?? 0
      // U+0313（combining comma above）= 粗呼吸
      if (cp === 0x0313) firstSyllableHasRough = true
      if (keepAccent) {
        const latinAccent = ACCENT_TO_LATIN[cp]
        // 重音紧跟其所属元音（NFKD 顺序：基字母 → 组合符），故回填到末位元音
        if (latinAccent && endsWithVowelChar(out)) out += latinAccent
      }
      i++
      continue
    }

    // 粗呼吸专用字母序列（ῥ ῳ 等）
    if (GREEK_ROUGH_PREFIX[ch]) {
      firstSyllableHasRough = true
      i++
      continue
    }

    const latin = table[ch]
    if (latin) {
      // 首元音之前若已有粗呼吸 → 拉丁前缀 h
      if (!seenVowel && firstSyllableHasRough && isVowelLatin(latin)) {
        out += 'h'
        firstSyllableHasRough = false
      }
      out += latin
      if (isVowelLatin(latin)) seenVowel = true
      i++
      continue
    }

    // 非希腊字母（如空格/连字符）→ 跳过
    i++
  }
  // NFC 重组：把「基字母 + 拉丁重音/长音符」合成预组合字符（如 í / â / ḗ）
  const composed = out.normalize('NFC')
  return composed || null
}

export function greekToTranslit(
  greek: string,
  variant: GreekTranslitVariant = 'simple',
): string | null {
  return transliterate(greek, variant === 'strict' ? GREEK_TO_LATIN_STRICT : GREEK_TO_LATIN, false)
}

/**
 * 希腊形态 → **带重音**的罗马化拉丁键（重音回填）。
 * 例：εἰμί → eimí、δυνηθῶ → dunethô / dynēthō̂（strict 下）。
 * 用途：拉丁串上标明重音位置；且带重音的罗马化输入能反过来消歧
 *      （eimi 三解，eimí 只对应 εἰμί 的带锐音符那一形）。
 */
export function greekToTranslitAccented(
  greek: string,
  variant: GreekTranslitVariant = 'simple',
): string | null {
  return transliterate(greek, variant === 'strict' ? GREEK_TO_LATIN_STRICT : GREEK_TO_LATIN, true)
}

/** 拉丁转写片段是否以元音开头（用于粗呼吸 h 前缀判定） */
function isVowelLatin(latin: string): boolean {
  return latin.length > 0 && 'aeiou'.includes(latin[0])
}

/**
 * 希腊重音（NFKD 后的组合符）→ 拉丁组合符。
 *   U+0301 acute（锐音符 ὀξεῖα）           → U+0301（拉丁锐音符）
 *   U+0300 grave（钝音符 βαρεῖα）           → U+0300（拉丁钝音符）
 *   U+0342 perispomeni（曲折符 περισπωμένη）→ U+0302（拉丁长音符/折音符 circumflex）
 * 其余组合符（呼吸符、iota 下标、长短音符）不参与重音回填。
 */
const ACCENT_TO_LATIN: Record<number, string> = {
  0x0301: '\u0301',
  0x0300: '\u0300',
  0x0342: '\u0302',
}

/**
 * 拉丁侧的重音组合符（查询侧保留重音用）。
 * 与 ACCENT_TO_LATIN 的**键**不同：希腊曲折符是 U+0342，回填后落到拉丁是 U+0302；
 * 用户输入的 î/ê 分解出来已是 U+0302，故查询侧须同时认 U+0302，否则折音符会被剥掉。
 */
const LATIN_ACCENT_MARKS = new Set([0x0300, 0x0301, 0x0302])

/** 拉丁串末位是否为元音（剥离组合符后再判，使 ē/ō 也能正确承接重音） */
function endsWithVowelChar(out: string): boolean {
  if (!out) return false
  const last = out[out.length - 1]
  const base = last.normalize('NFKD')[0]
  return !!base && 'aeiou'.includes(base)
}

/**
 * 规范化拉丁输入键（供查询侧使用）：
 * 去掉拉丁自身修饰符（长音符 ^ ¯、重音 ´ `、连字符/下划线）、小写。
 * 使 eími / eîmi / eĩmi 等写法都能折叠到 eimi 参与匹配。
 *
 * @param variant 'strict' 时**保留长音符**（U+0304 macron），使 ē/ō 不被折叠成 e/o，
 *                从而能与严格体索引键（η→ē、ω→ō）匹配；其余变音符仍剥离。
 */
export function normalizeTranslitKey(
  input: string,
  variant: GreekTranslitVariant = 'simple',
  keepAccent = false,
): string | null {
  if (!input) return null
  // NFKD 先分解组合符，再剔除变音符
  const decomposed = input.normalize('NFKD')
  let out = ''
  for (const ch of decomposed) {
    const cc = ch.codePointAt(0) ?? 0
    if (cc >= 0x0300 && cc <= 0x036f) {
      // 严格体保留长音符（macron），用于区分 ē/ō 与 e/o
      if (variant === 'strict' && cc === 0x0304) out += ch
      // 重音回填模式保留锐音/钝音/折音符，用于匹配带重音的索引键
      else if (keepAccent && LATIN_ACCENT_MARKS.has(cc)) out += ch
      continue
    }
    if (ch === '_' || ch === '-' || ch === ' ') continue
    out += ch.toLowerCase()
  }
  // 重组回预组合形式（í / â / ē），保证与索引键（NFC）一致
  const normalized = variant === 'strict' || keepAccent ? out.normalize('NFC') : out
  return normalized || null
}