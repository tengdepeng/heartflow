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
// 已落地：词尾连写边界（裸辅音补 virama）+ 多词/复合词空格透传 + 合体字（virama 连写簇如 क्ष/ज्ञ/कृष्ण）。
// DEFER（后续）：罕见辅音变体（吠陀重音标记等）· 与 sandhi 串联的全流程入口。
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

/** 天城体辅音 → IAST（含 nukta 复合，取无元音的裸辅音） */
const DEVANAGARI_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
  'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
  'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
  'ळ': 'ḷ', 'क़': 'q', 'ख़': 'ḵ', 'ग़': 'ġ', 'ज़': 'ż', 'ड़': 'ṛ̂', 'ढ़': 'ṛ̂h',
  'ऱ': 'r̥', 'ऴ': 'ḷha',
}

/** IAST → 天城体辅音（含 nukta 复合，取裸辅音形式） */
const IAST_TO_DEVANAGARI_CONSONANT: Record<string, string> = {
  k: 'क', kh: 'ख', g: 'ग', gh: 'घ', 'ṅ': 'ङ',
  c: 'च', ch: 'छ', j: 'ज', jh: 'झ', 'ñ': 'ञ',
  'ṭ': 'ट', 'ṭh': 'ठ', 'ḍ': 'ड', 'ḍh': 'ढ', 'ṇ': 'ण',
  t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न',
  p: 'प', ph: 'फ', b: 'ब', bh: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व',
  'ś': 'श', 'ṣ': 'ष', s: 'स', h: 'ह',
  'ḷ': 'ळ', 'q': 'क़', 'ḵ': 'ख़', 'ġ': 'ग़', 'ż': 'ज़',
  'ḹ': 'ऴ',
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
      const cons = DEVANAGARI_CONSONANTS[ch]
      i++
      // 附点 nukta（如 ऩ → ṩ）
      if (i < text.length && text[i] === '़') {
        clusters.push(cons + '̃')
        i++
        continue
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
    // 辅音（先试双码点再试单码点：kh/ḍh/gh 等）
    let cons: string | null = null
    let clen = 0
    for (const len of [2, 1]) {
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
