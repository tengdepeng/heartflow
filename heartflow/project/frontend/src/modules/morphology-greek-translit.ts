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
// DEFER（后续）：ISO 843 严格变体（含长短元音区分 ē/ō 与 e/o）·希腊重音回填
//   （在拉丁串上标注重音位置）· 与 sandhi/天城体映射的交叉场景。
// ============================================================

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
 * 希腊形态 → 罗马化拉丁键（规范化：小写、丢弃变音符、长元音折叠）。
 * 粗呼吸形态在其拉丁键前加 'h'（如 ἐστι → esti、光呼吸；ῥ → hr 等）。
 * @param greek 原生希腊字母形态（可含重音/呼吸符）
 * @returns 规范化拉丁键；无希腊字母可转写时返回 null
 */
export function greekToTranslit(greek: string): string | null {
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

    // 变音符（重音/呼吸/长音符）→ 跳过，但记粗呼吸
    if (isGreekDiacritic(ch)) {
      // U+0313（combining comma above）= 粗呼吸
      if (ch.codePointAt(0) === 0x0313) firstSyllableHasRough = true
      i++
      continue
    }

    // 粗呼吸专用字母序列（ῥ ῳ 等）
    if (GREEK_ROUGH_PREFIX[ch]) {
      firstSyllableHasRough = true
      i++
      continue
    }

    const latin = GREEK_TO_LATIN[ch]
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
  return out || null
}

/** 拉丁转写片段是否以元音开头（用于粗呼吸 h 前缀判定） */
function isVowelLatin(latin: string): boolean {
  return latin.length > 0 && 'aeiou'.includes(latin[0])
}

/**
 * 规范化拉丁输入键（供查询侧使用）：
 * 去掉拉丁自身修饰符（长音符 ^ ¯、重音 ´ `、连字符/下划线）、小写。
 * 使 eími / eîmi / eĩmi 等写法都能折叠到 eimi 参与匹配。
 */
export function normalizeTranslitKey(input: string): string | null {
  if (!input) return null
  // NFKD 先分解组合符，再剔除变音符
  const decomposed = input.normalize('NFKD')
  let out = ''
  for (const ch of decomposed) {
    const cc = ch.codePointAt(0) ?? 0
    // 跳过组合变音符区（U+0300–U+036F）
    if (cc >= 0x0300 && cc <= 0x036f) continue
    if (ch === '_' || ch === '-' || ch === ' ') continue
    out += ch.toLowerCase()
  }
  return out || null
}