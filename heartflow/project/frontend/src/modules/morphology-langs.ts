// ============================================================
// 古典语引 · 多语言判别（波次②脚手架）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次② 多语言扩展的入口层。
// 纯函数、零副作用、零网络；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件）：定义支持语言枚举 + 基于文字系统的语言判别（希腊字母 / 天城体）
//   + 跨引擎统一路由层（resolveClassicalVerb）：输入任意古典语动词变形体，
//   先按文字系统粗判别语言，再委派对应引擎的 analyze* 精确还原（拉丁语走显式指定，
//   因其 IAST/罗马化与梵语同为拉丁字母、无法凭字符区分）。
//   依赖 morphology-greek（希腊原生字母，含重音呼吸符）与 morphology-sanskrit（IAST 罗马化），
//   二者均为纯函数数据驱动，本文件仅做路由与结果归一，零网络零副作用。
//   多解能力：引擎层（希腊 685818a / 梵语 ea5e3535）+ 本路由层 resolveClassicalVerbs 均已落地。
//   与 sandhi 串联已落地（连声索引 + 路由兜底）。
// 波次② 后续子切片已全部收口：易混淆形态标记 UI（7823bae A / 1ca841a0 B / 83b8056f C）· 与三维 FSRS·磨耳朵联动（8f26c2e6）。
// ============================================================

/** 古典语引支持的语言标签 */
export type ClassicalLanguage = 'latin' | 'greek' | 'sanskrit' | 'arabic'

/** 已纳入引擎的语言（latin 为波次① 已落地；greek/sanskrit 为波次② 脚手架；arabic 为候选 D 第一门） */
export const CLASSICAL_LANGUAGES: ClassicalLanguage[] = ['latin', 'greek', 'sanskrit', 'arabic']

/** 各语言中文名（供 UI 展示） */
export const CLASSICAL_LANGUAGE_LABELS: Record<ClassicalLanguage, string> = {
  latin: '拉丁语',
  greek: '古希腊语',
  sanskrit: '梵语',
  arabic: '阿拉伯语',
}

/** 字符是否落在希腊字母 Unicode 区块（Greek and Coptic + Greek Extended） */
function isGreekScriptChar(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return (cc >= 0x0370 && cc <= 0x03ff) || (cc >= 0x1f00 && cc <= 0x1fff)
}

/** 字符是否落在天城体（Devanagari）Unicode 区块 */
function isDevanagariChar(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return cc >= 0x0900 && cc <= 0x097f
}

/**
 * 语言判别：基于文字系统（不依赖任何词库）。
 * - 含希腊字母 → 'greek'
 * - 含天城体 → 'sanskrit'
 * - 含阿拉伯字母 → 'arabic'（候选 D 新增；与希腊同为「任一字符命中即判定」，无歧义）
 * - 其余（拉丁字母 / 罗马化转写 / 空串）→ null（拉丁语由调用方显式按语言查，不在此自动判别）
 * 说明：罗马化转写（如 "eimi"）无法仅凭字符判别，需调用方携带语言上下文，本函数仅作「原生文字」粗判别。
 */
export function detectClassicalLanguage(form: string): ClassicalLanguage | null {
  if (!form) return null
  let hasDevanagari = false
  let hasArabic = false
  for (const ch of form) {
    if (isGreekScriptChar(ch)) return 'greek'
    if (isArabicScriptChar(ch)) hasArabic = true
    if (isDevanagariChar(ch)) hasDevanagari = true
  }
  if (hasArabic) return 'arabic'
  return hasDevanagari ? 'sanskrit' : null
}


// ============================================================
// 跨引擎统一路由（波次② 判别联动）
// ============================================================

import {
  analyzeGreekVerbs,
  analyzeGreekVerbTranslits,
  type GreekVerbAnalysis,
} from './morphology-greek'
import {
  analyzeSanskritVerbs,
  analyzeSanskritVerbsWithSandhi,
  type SanskritVerbAnalysis,
} from './morphology-sanskrit'
import {
  analyzeArabicVerbs,
  isArabicScriptChar,
  arabicAnalysisLabel,
  type ArabicVerbAnalysis,
} from './morphology-arabic'
import { devanagariToIast } from './morphology-sanskrit-devanagari'

/** 跨引擎统一的动词还原结果（把希腊/梵语各自的语法维度归一到一块） */
export interface ClassicalVerbResolution {
  /** 判别出的语言（'latin' 仅在调用方显式指定时出现） */
  language: ClassicalLanguage
  /** 该语言引擎的原生分析结果（保留各自维度细节：希腊 person / 梵语 purusha·root 等） */
  analysis: GreekVerbAnalysis | SanskritVerbAnalysis | ArabicVerbAnalysis
  /** 引用形（两引擎共有字段，便于统一展示） */
  citation: string
  /** 原形/词根真源（希腊 lemma、梵语 root） */
  lemma: string
  /** 归一后的可读标签串（各引擎 features 语义对齐后拼接） */
  label: string
}

/**
 * 统一还原：输入任意古典语动词变形体，自动路由到对应语言引擎并还原。
 *
 * 路由策略（纯函数、确定性）：
 * 1. 先用 detectClassicalLanguage 按「原生文字系统」粗判别（希腊字母 → greek、天城体 → sanskrit）。
 * 2. 粗判别命中 → 委派对应引擎的 analyze* 精确还原（大小写不敏感，库内带重音小写存储）。
 * 3. 粗判别未命中（拉丁字母 / 罗马化 / 空串）→ 若调用方显式传入 hintLanguage 则按 hint 委派；
 *    否则返回 null——罗马化转写（如 IAST梵语、拉丁语）无法凭字符区分语言，须由调用方携带语言上下文。
 * 4. 命中 sanskrit 时，若输入是天城体（Devanagari）则先转 IAST 再查引擎（引擎词库以 IAST 存储），
 *    使天城体书写/输入也能定位形态；IAST 输入原样查询（见 morphology-sanskrit-devanagari）。
 * 5. 命中 greek 时，原生希腊字母精确匹配失败会回退罗马化转写索引（如 esti → ἐστí），
 *    使罗马化输入自动识别（见 morphology-greek-translit）。
 *
 * @param form 变形体（原生希腊字母 / 天城体 / IAST 罗马化 / 拉丁字母）
 * @param hintLanguage 可选语言提示：用于罗马化等无法凭字符判别的场景（显式指定 latin/sanskrit 等）
 */
/**
 * 统一还原（一形多解）：与 resolveClassicalVerb 同一套路由策略，但返回**全部**候选解读。
 *
 * 古典语同形极多（希腊 ᾖ = present 与 aorist 虚拟式、eimi = εἰμί pres 与 εἷμι perf；
 * 梵语 āsa = 完成时 1sg/3sg/2pl、vidus = 现在时与完成时 3pl），
 * 单值路由只能给出先到的一条，UI 需要提示「这一形有多种解读」时须用本函数。
 *
 * 未命中（含 latin、空串、无 hint 的罗马化）返回空数组，不抛错。
 */
export function resolveClassicalVerbs(
  form: string,
  hintLanguage?: ClassicalLanguage,
): ClassicalVerbResolution[] {
  if (!form) return []
  const detected = detectClassicalLanguage(form)
  // 粗判别优先；未命中才用调用方提示（罗马化场景）
  const language = detected ?? hintLanguage ?? null
  if (!language) return []

  if (language === 'greek') {
    // 先试原生希腊字母精确匹配；未命中再试罗马化转写索引（罗马化输入自动识别）
    const native = analyzeGreekVerbs(form)
    const list = native.length > 0 ? native : analyzeGreekVerbTranslits(form)
    return list.map(toGreekResolution)
  }

  if (language === 'sanskrit') {
    // 天城体（Devanagari）输入先转 IAST 再查引擎——引擎词库以 IAST 存储；
    // 已是 IAST 的输入原样查询（转换函数对非天城体返回 null，不影响既有路径）
    const iast = devanagariToIast(form) ?? form
    const direct = analyzeSanskritVerbs(iast)
    if (direct.length > 0) return direct.map(toSanskritResolution)
    // 连声兜底：输入可能是两个词连声后的连写形（如 asmyasti = asmi + asti），
    // 词库直接查不到 → 走正向生成的连声索引还原，取左词的候选。
    return analyzeSanskritVerbsWithSandhi(iast).map(toSanskritResolution)
  }

  if (language === 'arabic') {
    // 候选 D 第一门：原生阿拉伯脚本由 detectClassicalLanguage 直接判定，
    // 无罗马化歧义（阿拉伯语有原生元音符号），故无需 hint 回退分支。
    return analyzeArabicVerbs(form).map(toArabicResolution)
  }

  // latin：波次① 拉丁引擎走 morphology-irregular，其反向索引不在本模块，
  // 故此处仅按语言上下文透传（由调用方用拉丁引擎自行还原）；不臆造分析结果。
  return []
}

/**
 * 统一还原：输入任意古典语动词变形体，自动路由到对应语言引擎并还原。
 * 同形时返回先登记的那条（与多解改造前行为完全一致，向后兼容）；
 * 要全部候选请用 resolveClassicalVerbs。
 */
export function resolveClassicalVerb(
  form: string,
  hintLanguage?: ClassicalLanguage,
): ClassicalVerbResolution | null {
  const list = resolveClassicalVerbs(form, hintLanguage)
  return list.length > 0 ? list[0] : null
}

/** 希腊分析结果 → 统一还原结果 */
function toGreekResolution(analysis: GreekVerbAnalysis): ClassicalVerbResolution {
  return {
    language: 'greek',
    analysis,
    citation: analysis.citation,
    lemma: analysis.lemma,
    label: greekAnalysisLabel(analysis),
  }
}

/** 梵语分析结果 → 统一还原结果 */
function toSanskritResolution(analysis: SanskritVerbAnalysis): ClassicalVerbResolution {
  return {
    language: 'sanskrit',
    analysis,
    citation: analysis.citation,
    lemma: analysis.root,
    label: sanskritAnalysisLabel(analysis),
  }
}

/** 阿拉伯语分析结果 → 统一还原结果（候选 D 新增） */
function toArabicResolution(analysis: ArabicVerbAnalysis): ClassicalVerbResolution {
  return {
    language: 'arabic',
    analysis,
    citation: analysis.citation,
    lemma: analysis.lemma,
    label: arabicAnalysisLabel(analysis),
  }
}

/** 希腊分析结果 → 归一标签（语态·时态·人称） */
function greekAnalysisLabel(a: GreekVerbAnalysis): string {
  const parts: string[] = []
  parts.push(a.mood, a.voice, a.tense)
  if (a.person) parts.push(a.person)
  if (a.gender) parts.push(a.gender)
  return parts.join('·')
}

/** 梵语分析结果 → 归一标签（语态·时态·人称·性；梵语人称维度名purusha） */
function sanskritAnalysisLabel(a: SanskritVerbAnalysis): string {
  const parts: string[] = []
  parts.push(a.mood, a.voice, a.tense)
  if (a.purusha) parts.push(a.purusha)
  if (a.number) parts.push(a.number)
  if (a.gender) parts.push(a.gender)
  return parts.join('·')
}
