// ============================================================
// 古典语引 · 梵语 IAST ↔ 天城体（Devanagari）变体映射（波次②）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」波次② DEFER「天城体变体映射」。
// 纯函数、零副作用、零网络；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件）：IAST（国际印度学文学会转写，罗马化）↔ 天城体（Devanagari）双向转换。
//   定位：梵语形态引擎（morphology-sanskrit）词库以 IAST 存储；天城体是梵语的正字法，
//   用户/文献常以天城体书写或输入。本文件提供双向转换，使天城体输入能映射回 IAST 词库命中。
// 边界（严守「不编造」，超出权威子集返回 null 而非臆造）：
//   · 天城体是复杂文字（字素簇=辅音+元音符号+ virama 组合 + 独立元音符），本文件按
//     「辅音/元音符号/virama/独立元音/Nukta」四类字素簇解析，覆盖学术通用 IAST↔天城体
//     对应；未收录的组合（罕见变体、复合词连写边界）返回 null，由调用方决定降级策略。
//   · 本文件不做连声（sandhi）——连声是形态外的音变规则，见 morphology-sanskrit-sandhi。
// 已落地：词尾连写边界（裸辅音补 virama）+ 多词/复合词空格透传 + 合体字（virama 连写簇如 क्ष/ज्ञ/कृष्ण）
//   + 罕见辅音变体（nukta 借音 क़/ख़/ग़/ज़/ड़/ढ़、南印度语支 ऩ/ऱ/ऴ、长元音化 ḹ 不再被辅音表抢占）
//   + 吠陀/重音标记（U+0951–U+0954 与 Vedic Extensions：按「不臆造」剥离而非返 null）。
// 已落地（3e8c62d9）：与 sandhi 串联——morphology-langs 梵语路由「直查优先 + 连声兜底」，天城体连写形经转写命中连声索引。
// ============================================================

/** 天城体元音符号（依附于前置辅音，构成字素簇的元音部分） */
const DEVANAGARI_VOWEL_SIGNS: Record<string, string> = {
  'ा': 'ā', // आ
  'ि': 'i', // इ
  'ी': 'ī', // ई
  'ु': 'u', // उ
  'ू': 'ū', // ऊ
  'ृ': 'ṛ', // ऋ
  'ॄ': 'ṝ', // ॠ
  'ॢ': 'ḷ', // ऌ
  'ॣ': 'ḹ', // ॡ
  'े': 'e', // ए
  'ै': 'ai', // ऐ
  'ो': 'o', // ओ
  'ौ': 'au', // औ
}

/** 天城体独立元音（不依附辅音，自成字素簇） */
const DEVANAGARI_INDEPENDENT_VOWELS: Record<string, string> = {
  'अ': 'a', // अ
  'आ': 'ā', // आ
  'इ': 'i', // इ
  'ई': 'ī', // ई
  'उ': 'u', // उ
  'ऊ': 'ū', // ऊ
  'ऋ': 'ṛ', // ऋ
  'ॠ': 'ṝ', // ॠ
  'ऌ': 'ḷ', // ऌ
  'ॡ': 'ḹ', // ॡ
  'ए': 'e', // ए
  'ऐ': 'ai', // ऐ
  'ओ': 'o', // ओ
  'औ': 'au', // औ
}

/** 天城体 virama（杀音节，删除前辅音的 inherent a） */
const VIRAMA = '्'

/** 天城体辅音 → IAST（取值一律为**裸辅音**；inherent a 由 devanagariToIast 的音节逻辑追加） */
const DEVANAGARI_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
  'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
  'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
  // 罕见独立辅音（南印度语支 / 吠陀用字）。取值必须是裸辅音——写成带 a 的形式会叠出双 a
  // （此前 'ऴ': 'ḷha' 正是此缺陷：音节逻辑再补一个 a，实得 ḷhaa）。
  'ळ': 'ḷ',  // ळ → ḷa
  'ऴ': 'ḷh', // ऴ → ḷha
  'ऩ': 'ṉ',  // ऩ → ṉa
  'ऱ': 'ṟ',  // ऱ → ṟa（此前误取 'r̥'：那是元音化 r 的非标准写法，且反向无映射）
}

/**
 * 「辅音 + nukta（U+093C）」借音字。
 * ⚠️ 关键（本刀真实缺陷）：这些**不能**登记进 DEVANAGARI_CONSONANTS —— devanagariToIast 按
 * **单字符**取簇首，多字符键（如 'क़'）永远取不到 ⇒ 'क़': 'q' 这类条目是死代码，
 * 实际走的是通用 nukta 分支产出 'k̃'，与反向表的 'q' 对不上，双向全崩。
 * 改由本表按簇首辅音查 nukta 复合。ड़/ढ़ 沿用带抑扬符的 ṛ̂ 系写法，
 * 以免与元音化 ṛ（ऋ）抢同一个符号造成不可逆歧义。
 */
const DEVANAGARI_NUKTA_LOAN: Record<string, string> = {
  'क': 'q',   // क़
  'ख': 'ḵ',   // ख़
  'ग': 'ġ',   // ग़
  'ज': 'ż',   // ज़
  'ड': 'ṛ̂',  // ड़
  'ढ': 'ṛ̂h', // ढ़
}

/**
 * 吠陀 / 重音标记（U+0951–U+0954 与 Vedic Extensions 区块），属非音段成分。
 * 策略：**剥离，不臆造**。吠陀三调（udātta / anudātta / svarita）的 IAST 记法各家不一
 * （acute / grave / circumflex 均有主张），按宪法「不臆造」红线，本模块只保证
 * 含重音的文本**仍能转换**（此前含重音必然整词返 null），重音信息在转换中剥离、反向不还原。
 */
const VEDIC_ACCENT_MARKS = new Set([
  '॑', // U+0951 DEVANAGARI STRESS SIGN UDATTA
  '॒', // U+0952 DEVANAGARI STRESS SIGN ANUDATTA
  '॓', // U+0953 DEVANAGARI GRAVE ACCENT
  '॔', // U+0954 DEVANAGARI ACUTE ACCENT
  '᳐', // U+1CD0 VEDIC TONE KARSHANA
  '᳑', // U+1CD1 VEDIC TONE SHARA
  '᳒', // U+1CD2 VEDIC TONE PRENKHA
  '᳚', // U+1CDA VEDIC TONE DOUBLE SVARITA
  '᳠', // U+1CE0 VEDIC TONE RIG VEDIC SVARITA
])

/** 天城体 nukta 附点（U+093C） */
const NUKTA = '़'

/** IAST → 天城体辅音（含 nukta 复合，取裸辅音形式） */
const IAST_TO_DEVANAGARI_CONSONANT: Record<string, string> = {
  k: 'क', kh: 'ख', g: 'ग', gh: 'घ', 'ṅ': 'ङ',
  c: 'च', ch: 'छ', j: 'ज', jh: 'झ', 'ñ': 'ञ',
  'ṭ': 'ट', 'ṭh': 'ठ', 'ḍ': 'ड', 'ḍh': 'ढ', 'ṇ': 'ण',
  t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न',
  p: 'प', ph: 'फ', b: 'ब', bh: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व',
  'ś': 'श', 'ṣ': 'ष', s: 'स', h: 'ह',
  'ḷ': 'ळ',
  // 借音字（nukta 复合）——与 DEVANAGARI_NUKTA_LOAN 一一对应，保证双向可逆
  'q': 'क़', 'ḵ': 'ख़', 'ġ': 'ग़', 'ż': 'ज़', 'ṛ̂': 'ड़', 'ṛ̂h': 'ढ़',
  // 罕见独立辅音
  'ṉ': 'ऩ', 'ṟ': 'ऱ', 'ḷh': 'ऴ',
  // ⚠️ 'ḹ' 不可登记为辅音：它是长元音化 ḷ（ॡ / ॣ）。登记在此会抢在独立元音表之前生效
  // （tokenizer 先试辅音），导致 iastToDevanagari('ḹ') 产出 'ऴ' 而非 'ॡ' —— 正是本刀修的缺陷。
}

/** IAST 独立元音 → 天城体独立元音（词首无辅音时用） */
const IAST_TO_DEVANAGARI_INDEPENDENT_VOWEL: Record<string, string> = {
  a: 'अ', 'ā': 'आ', i: 'इ', 'ī': 'ई', u: 'उ', 'ū': 'ऊ',
  'ṛ': 'ऋ', 'ṝ': 'ॠ', 'ḷ': 'ऌ', 'ḹ': 'ॡ',
  e: 'ए', ai: 'ऐ', o: 'ओ', au: 'औ',
}

/** IAST 元音 → 天城体元音符号（依附辅音时用） */
const IAST_TO_DEVANAGARI_VOWEL_SIGN: Record<string, string> = {
  a: '', // inherent a，无符号
  'ā': 'ा', i: 'ि', 'ī': 'ी', u: 'ु', 'ū': 'ू',
  'ṛ': 'ृ', 'ṝ': 'ॄ', 'ḷ': 'ॢ', 'ḹ': 'ॣ',
  e: 'े', ai: 'ै', o: 'ो', au: 'ौ',
}

/** 天城体其它有意义的字符（visarga/avagraha/anusvara 等） */
const DEVANAGARI_OTHER: Record<string, string> = {
  'ः': 'ḥ', // ः visarga
  'ँ': 'm̐', // ँ candrabindu（IAST 用 m̐ 复合，非标准，转写标记）
  'ं': 'ṃ', // ं anusvara（IAST ṃ）
  'ऽ': "'", // ऽ avagraha
}

const OTHER_TO_DEVANAGARI: Record<string, string> = {
  'ḥ': 'ः', 'ṃ': 'ं', "'": 'ऽ',
  'm̐': 'ँ', // candrabindu（此前缺反向映射：'ँ' → 'm̐' 后无法还原，且 'm̐' 会被拆成 m + 未收录组合符）
}

// ============================================================
// 天城体 → IAST
// ============================================================

/** 判断是否天城体字符（含元音符号/virama/Nukta 附点/组合） */
function isDevanagari(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return cc >= 0x0900 && cc <= 0x097f
}

/**
 * 天城体 → IAST（罗马化）。
 * 按「字素簇」单趟解析再序列化，避免逐字符对称判定的相互破坏：
 *   簇形 = [独立元音] | [辅音(可带元音符号 | virama | 无)] | [符号]
 * 辅音带元音符号 → 显式元音；带 virama → 连写（删 inherent a）；无元音符号 → inherent a。
 * 未收录组合返回 null（不臆造）。
 * @param text 天城体字符串
 * @returns IAST 字符串；无法完整转换（空/含非天城体/未收录组合）时返回 null
 */
export function devanagariToIast(text: string): string | null {
  if (!text) return null
  const clusters: string[] = []
  let i = 0
  while (i < text.length) {
    const ch = text[i]

    // 独立元音（如 अ / आ / ए / औ）
    if (DEVANAGARI_INDEPENDENT_VOWELS[ch]) {
      clusters.push(DEVANAGARI_INDEPENDENT_VOWELS[ch])
      i++
      continue
    }
    // 词间空格（复合词/词组边界）：透传，使多词天城体能整体转 IAST
    if (ch === ' ') {
      clusters.push(' ')
      i++
      continue
    }
    // 其它符号（ः ं ऽ ँ）
    if (DEVANAGARI_OTHER[ch]) {
      clusters.push(DEVANAGARI_OTHER[ch])
      i++
      continue
    }
    // 辅音（含 nukta 复合）
    if (isDevanagari(ch) && DEVANAGARI_CONSONANTS[ch]) {
      let cons = DEVANAGARI_CONSONANTS[ch]
      i++
      // 附点 nukta：优先取借音表登记的 IAST（如 क़ → q）；未登记的返回原音 + 组合颚化符的通用写法。
      // 注意此处**不能 continue**——须继续走下方元音 / virama 逻辑，否则 'क़ा' 的元音符号会被丢，
      // 而独自存在的 'क़' 也拿不到 inherent a（此前正是 'k̃'，与反向表的 'q' 对不上）。
      if (i < text.length && text[i] === NUKTA) {
        cons = DEVANAGARI_NUKTA_LOAN[ch] ?? cons + '̃'
        i++
      }
      if (i < text.length && DEVANAGARI_VOWEL_SIGNS[text[i]] !== undefined) {
        clusters.push(cons + DEVANAGARI_VOWEL_SIGNS[text[i]])
        i++
      } else if (i < text.length && text[i] === VIRAMA) {
        clusters.push(cons) // 显式 virama：辅音连写，删 inherent a
        i++
      } else {
        clusters.push(cons + 'a') // 无元音符号 → 发 inherent a（不论后面是否有辅音）
      }
      continue
    }
    // 吠陀 / 重音标记：剥离（不臆造 IAST 重音记法），使含重音的文本仍能转换而非整词返 null
    if (VEDIC_ACCENT_MARKS.has(ch)) {
      i++
      continue
    }
    return null // 无法识别的天城体字符 → 失败
  }
  // 多词输入首尾空格不参与转写，内部空格保留
  const joined = clusters.join('').replace(/ +/g, ' ')
  const trimmed = joined.trim()
  return trimmed || null
}

// ============================================================
// IAST → 天城体
// ============================================================

/**
 * IAST → 天城体。
 * 单趟 tokenize：先合并双码点单元音（ai/au）与双码点辅音（kh/ḍh 等），
 * 再序列化——每辅音按其后接元音决定用元音符号 / 独立元音 / inherent a。
 * 未收录字符返回 null。
 * @param text IAST 字符串
 * @returns 天城体字符串；无法完整转换（含未收录字符）时返回 null
 */
export function iastToDevanagari(text: string): string | null {
  if (!text) return null

  type Tok =
    | { kind: 'cons'; cons: string }   // 辅音（元音归属序列化阶段决定）
    | { kind: 'indep'; v: string }     // 独立元音 token
    | { kind: 'other'; v: string }     // ḥ ṃ ' 等
    | { kind: 'space' }                // 词间空格（复合词/词组边界）

  const toks: Tok[] = []
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    // candrabindu（IAST 记音 m̐ = m + U+0310）：必须**先于**辅音匹配，
    // 否则 'm' 会先被当普通辅音吃掉，剩下的 U+0310 未收录 ⇒ 整词返 null。
    if (rest.startsWith('m̐')) {
      toks.push({ kind: 'other', v: 'm̐' })
      i += 'm̐'.length
      continue
    }
    // 辅音（先试三/双码点再试单码点：ṛ̂h / kh / ḍh 等）
    let cons: string | null = null
    let clen = 0
    for (const len of [3, 2, 1]) { // 3：容纳 'ढ़' 的 ṛ̂h（ṛ + U+0302 + h 三码点）
      const cand = rest.slice(0, len)
      if (IAST_TO_DEVANAGARI_CONSONANT[cand]) {
        cons = IAST_TO_DEVANAGARI_CONSONANT[cand]
        clen = len
        break
      }
    }
    if (cons) {
      toks.push({ kind: 'cons', cons })
      i += clen
      continue
    }
    // 双码点单元音 ai / au
    if (rest.startsWith('ai') || rest.startsWith('au')) {
      toks.push({ kind: 'indep', v: rest.slice(0, 2) })
      i += 2
      continue
    }
    // 单码点元音
    if (rest[0] && IAST_TO_DEVANAGARI_INDEPENDENT_VOWEL[rest[0]]) {
      toks.push({ kind: 'indep', v: rest[0] })
      i++
      continue
    }
    // 词间空格（复合词/词组边界）：透传，使多词 IAST 能整体转天城体
    if (rest[0] === ' ') {
      toks.push({ kind: 'space' })
      i++
      continue
    }
    // 其它符号（ḥ ṃ '）
    if (OTHER_TO_DEVANAGARI[rest[0]]) {
      toks.push({ kind: 'other', v: rest[0] })
      i++
      continue
    }
    return null // 未收录字符
  }

  // 序列化：辅音与其「后随元音」合成字素簇（用元音符号依附），
  // 跳过已消费的元音 token；无后随元音时按辅音簇/词尾规则给裸辅音或 inherent a。
  const out: string[] = []
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k]
    if (t.kind === 'indep') {
      // 独立元音 token：若上一辅音已消费它则不会走到这里；否则为词首元音
      out.push(IAST_TO_DEVANAGARI_INDEPENDENT_VOWEL[t.v])
    } else if (t.kind === 'space') {
      out.push(' ')
    } else if (t.kind === 'other') {
      out.push(OTHER_TO_DEVANAGARI[t.v])
    } else {
      const next = toks[k + 1]
      if (next && next.kind === 'indep' && next.v === 'a') {
        // 后随元音是 inherent a（IAST 里显式写出的 a）→ 天城体就是裸辅音，
        // inherent a 不需要元音符号；消费该 token
        out.push(t.cons)
        k++
      } else if (next && next.kind === 'indep') {
        // 辅音 + 后随元音 → 用元音符号，并跳过下一 token
        out.push(t.cons + IAST_TO_DEVANAGARI_VOWEL_SIGN[next.v])
        k++ // 消费该元音 token
      } else if (next && next.kind === 'cons') {
        // 辅音簇：IAST 中连续两个辅音无元音隔开（如 asti 的 st、kramet 的 kr）
        // → 天城体须加 virama（्）表示连写、本辅音不发 inherent a
        out.push(t.cons + VIRAMA)
      } else {
        // 词尾裸辅音 / 辅音后接空格或符号 → 天城体须加 virama（्）表示「不发 inherent a」。
        // 反例：vidus 若输出 विदुस（无 virama），回读即成 vidusa —— 连写边界丢失，
        // SEED 58 形中有 23 形以辅音结尾（smas/āsīt/bhavan/asitum…），此前全部往返不恒等。
        out.push(t.cons + VIRAMA)
      }
    }
  }
  // 多词输入首尾空格不参与转写，内部空格保留
  const joined = out.join('').replace(/ +/g, ' ')
  const trimmed = joined.trim()
  return trimmed || null
}
