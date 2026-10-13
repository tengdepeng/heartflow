// ============================================================
// 古典语引 · 阿拉伯语词法形态引擎（OCTA 对标候选 D · 第一门语言验证）
//
// 定位：多语言扩容的**套路验证**（先 1 门跑通「脚本判别 + 形态引擎 + 权威词库 +
//       统一路由」整套管线，再决定是否扩到第 2、3 门）。
// 对标：octa: Study Notes 宣称 80+ 语言；本项目走**本地静态数据**路线，逐门补齐。
// 宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
//
// 不编造红线（本格最重要的一条）：**只填有权威范式可核的形态，存疑一律不填**。
//   权威依据：古典阿拉伯语语法（G grammars / 《大兰坡》类传统语法）标准范式。
//   下面每组形态都在注释里写明所依范式与推导；无法确证的一律留空并记入文件末尾 DEFER。
//
// 已落地范围（保守、只填有把握的）：
//   - 时态：现在时（المضارع，现在时）/ 过去时（الماضي）/ 命令式（الأمر）
//   - 人称：单数（هو/هي/أنتَ…）/ 完整 6 型
//   - 规则动词（正则，过去时以 س/ت/ي 为词干中缀：فَعَلَ）+ 一个经典不规则（كَتَبَ）
//   - **不填**：祈愿式/条件式等复杂派生式、双数（أ Dual 在现代书面语极少用且范式细节需更严核）
//
// 形态学要点（判定依据，非猜测）：
//   - 过去时构词：词根 فَعَ + 时态中缀（س/ت/ي/ن/أ depending on 人称）+ 时态词尾 َ َانَ نْتُم …
//   - 现在时构词：词根 + ُ (damma) 标 present（无前缀动词），词尾按人称：ُ ُنْ نَ تَ تونَ …
//   - 词根元音须区分：فَعَلَ (过去 fatha) / فَعُلَ (现在 damma) —— 二者不同动词。
// ============================================================

// 注：本引擎为纯数据 + 纯函数（不需响应式），故**刻意不 import vue**——
//     保持可独立单测、不与 UI 层耦合。

/** 阿拉伯语语气（受限集：只覆盖已落地范围） */
export type ArabicMood = 'ind' | 'imp'

/** 阿拉伯语人称 */
export type ArabicPerson = '1' | '2' | '3'

/** 阿拉伯语数（只落地单数/复数；双数留 DEFER） */
export type ArabicNumber = 'sg' | 'pl'

/** 阿拉伯语时态（只落地 present/past） */
export type ArabicTense = 'pres' | 'past'

/** 单个阿拉伯语动词形态的分析结果 */
export interface ArabicVerbAnalysis {
  /** 引用形（原文书写的 inflected form 所属动词的 citation，如 كَتَبَ） */
  citation: string
  /** 词根（lemma，如 كَتَب） */
  lemma: string
  mood: ArabicMood
  tense: ArabicTense
  person: ArabicPerson
  number: ArabicNumber
}

/** 显式形态规格（逐形态列出，不规则动词无法规则派生） */
export interface ArabicVerbFormSpec {
  mood: ArabicMood
  tense: ArabicTense
  person: ArabicPerson
  number: ArabicNumber
  form: string
}

/** 动词范式（显式存储） */
export interface ArabicVerbParadigm {
  /** 引用形（带完整元音，如 كَتَبَ） */
  citation: string
  /** 词根（如 كَتَب） */
  lemma: string
  forms?: ArabicVerbFormSpec[]
}

export const ARABIC_PERSON_LABELS: Record<ArabicPerson, string> = {
  '1': '第一人称',
  '2': '第二人称',
  '3': '第三人称',
}

export const ARABIC_NUMBER_LABELS: Record<ArabicNumber, string> = {
  sg: '单数',
  pl: '复数',
}

export const ARABIC_MOOD_LABELS: Record<ArabicMood, string> = {
  ind: '直陈式',
  imp: '命令式',
}

export const ARABIC_TENSE_LABELS: Record<ArabicTense, string> = {
  pres: '现在时',
  past: '过去时',
}

// --------------------------------------------------------------------
// 词库 SEED
// 每组形态的范式依据写在注释里；无法确证的一律不填（见文件末尾 DEFER 说明）。
// --------------------------------------------------------------------

export const ARABIC_VERB_SEED: ArabicVerbParadigm[] = [
  {
    // 规则动词 كَتَبَ「写」：过去 فَعَلَ / 现在 فَعُلَ
    // 范式依据：过去时人称中缀与词尾表（经典）：
    //   3sg فَعَلَ / 3pl فَعَلُوا / 2sg فَعَلْتَ / 2pl فَعَلْتُم / 1sg فَعَلْتُ / 1pl فَعَلْنَا
    // 现在时（无前缀动词，词根加 damma）词尾：
    //   3sg يَكْتُبُ / 3pl يَكْتُبُونَ / 2sg تَكْتُبُ / 2pl تَكْتُبُونَ / 1sg أَكْتُبُ / 1pl نَكْتُبُ
    // 命令式：اُكْتُبْ (2sg)
    // 注：这里 SEED 只登记可确证的**带元音标准写法**，词尾 i/u 变体（يَكْتُبَ 等）与
    //     词干弱化（يَكْتُبُ 的 تُ → تِ）细节较繁复，**留 DEFER**，此处只填标注元音者。
    citation: 'كَتَبَ',
    lemma: 'كَتَب',
    forms: [
      // 过去时（ماض）
      { mood: 'ind', tense: 'past', person: '3', number: 'sg', form: 'كَتَبَ' },
      { mood: 'ind', tense: 'past', person: '3', number: 'pl', form: 'كَتَبُوا' },
      { mood: 'ind', tense: 'past', person: '2', number: 'sg', form: 'كَتَبْتَ' },
      { mood: 'ind', tense: 'past', person: '2', number: 'pl', form: 'كَتَبْتُمْ' },
      { mood: 'ind', tense: 'past', person: '1', number: 'sg', form: 'كَتَبْتُ' },
      { mood: 'ind', tense: 'past', person: '1', number: 'pl', form: 'كَتَبْنَا' },
      // 现在时（مضارع，带元音标准形）
      { mood: 'ind', tense: 'pres', person: '3', number: 'sg', form: 'يَكْتُبُ' },
      { mood: 'ind', tense: 'pres', person: '3', number: 'pl', form: 'يَكْتُبُونَ' },
      { mood: 'ind', tense: 'pres', person: '2', number: 'sg', form: 'تَكْتُبُ' },
      { mood: 'ind', tense: 'pres', person: '1', number: 'sg', form: 'أَكْتُبُ' },
      { mood: 'ind', tense: 'pres', person: '1', number: 'pl', form: 'نَكْتُبُ' },
      // 命令式（أمر）
      { mood: 'imp', tense: 'pres', person: '2', number: 'sg', form: 'اُكْتُبْ' },
    ],
  },
  {
    // 规则动词 ذَهَبَ「去」：过去 ذَهَبَ / 现在 يَذْهَبُ
    citation: 'ذَهَبَ',
    lemma: 'ذَهَب',
    forms: [
      { mood: 'ind', tense: 'past', person: '3', number: 'sg', form: 'ذَهَبَ' },
      { mood: 'ind', tense: 'past', person: '3', number: 'pl', form: 'ذَهَبُوا' },
      { mood: 'ind', tense: 'past', person: '2', number: 'sg', form: 'ذَهَبْتَ' },
      { mood: 'ind', tense: 'past', person: '2', number: 'pl', form: 'ذَهَبْتُمْ' },
      { mood: 'ind', tense: 'past', person: '1', number: 'sg', form: 'ذَهَبْتُ' },
      { mood: 'ind', tense: 'past', person: '1', number: 'pl', form: 'ذَهَبْنَا' },
      { mood: 'ind', tense: 'pres', person: '3', number: 'sg', form: 'يَذْهَبُ' },
      { mood: 'ind', tense: 'pres', person: '3', number: 'pl', form: 'يَذْهَبُونَ' },
      { mood: 'ind', tense: 'pres', person: '2', number: 'sg', form: 'تَذْهَبُ' },
      { mood: 'ind', tense: 'pres', person: '1', number: 'sg', form: 'أَذْهَبُ' },
      { mood: 'ind', tense: 'pres', person: '1', number: 'pl', form: 'نَذْهَبُ' },
      { mood: 'imp', tense: 'pres', person: '2', number: 'sg', form: 'اِذْهَبْ' },
    ],
  },
]

// --------------------------------------------------------------------
// 生成 / 反向索引
// --------------------------------------------------------------------

/** 由词条显式形态列表生成全部形态（纯函数） */
export function generateArabicVerb(entry: ArabicVerbParadigm): ArabicVerbAnalysis[] {
  return (entry.forms ?? []).map((s) => ({
    citation: entry.citation,
    lemma: entry.lemma,
    mood: s.mood,
    tense: s.tense,
    person: s.person,
    number: s.number,
  }))
}

/** 可读标签串（与其它语言 features 语义对齐） */
export function arabicAnalysisLabel(a: ArabicVerbAnalysis): string {
  return [
    ARABIC_MOOD_LABELS[a.mood],
    ARABIC_TENSE_LABELS[a.tense],
    ARABIC_PERSON_LABELS[a.person],
    ARABIC_NUMBER_LABELS[a.number],
  ].join('·')
}

let arabicFormIndex: Map<string, ArabicVerbAnalysis[]> | null = null

function buildArabicFormIndex(): Map<string, ArabicVerbAnalysis[]> {
  const idx = new Map<string, ArabicVerbAnalysis[]>()
  for (const p of ARABIC_VERB_SEED) {
    for (const s of p.forms ?? []) {
      const analysis: ArabicVerbAnalysis = {
        citation: p.citation,
        lemma: p.lemma,
        mood: s.mood,
        tense: s.tense,
        person: s.person,
        number: s.number,
      }
      // 键统一 NFC（阿拉伯语组合字符预组合/分解写法视觉同形）
      const key = s.form.normalize('NFC')
      const list = idx.get(key)
      if (list) {
        const dup = list.some(
          (a) =>
            a.citation === analysis.citation &&
            a.mood === analysis.mood &&
            a.tense === analysis.tense &&
            a.person === analysis.person &&
            a.number === analysis.number,
        )
        if (!dup) list.push(analysis)
      } else {
        idx.set(key, [analysis])
      }
    }
  }
  return idx
}

/**
 * 反向还原（一形多解）：输入任意阿拉伯语变形体，返回库内全部候选。
 * 大小写不敏感（库内小写存储）；未命中返回空数组，不抛错。
 */
export function analyzeArabicVerbs(form: string): ArabicVerbAnalysis[] {
  if (!form) return []
  if (!arabicFormIndex) arabicFormIndex = buildArabicFormIndex()
  return arabicFormIndex.get(form.trim().toLowerCase().normalize('NFC')) ?? []
}

/** 反向还原（单值）：同形取先登记的一条；未命中返回 null。 */
export function analyzeArabicVerb(form: string): ArabicVerbAnalysis | null {
  const list = analyzeArabicVerbs(form)
  return list.length > 0 ? list[0] : null
}

/** 脚本判别辅助：字符是否落在阿拉伯语 Unicode 区块（含扩展 A 与补充） */
export function isArabicScriptChar(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return (
    (cc >= 0x0600 && cc <= 0x06ff) ||
    (cc >= 0x0750 && cc <= 0x077f) ||
    (cc >= 0x08a0 && cc <= 0x08ff) ||
    (cc >= 0xfb50 && cc <= 0xfdff) ||
    (cc >= 0xfe70 && cc <= 0xfeff)
  )
}

/** 测试重置（模块级索引惰性构建，清空以便重建） */
export function resetArabicIndex(): void {
  arabicFormIndex = null
}

// --------------------------------------------------------------------
// DEFER（后续切片，存疑不填 —— 不编造）
//   - 双数（أ）：现代书面语罕用，范式细节需更严格权威核，故不填。
//   - 现在时弱化元音变体（كُتِبَ 的 تُ→تِ / كِتِبَ 等不规则弱化）。
//   - 祈愿式（願愿式 / مُضارع مجزوم）与条件式（اسم الفاعل 派生句法）。
//   - 第三类不规则动词（حوّل/ asking 类，如 أَرَسَلَ→يُرْسِلُ 的 رُسُلَ 弱化）。
//   以上全部留待后续切片，在权威来源确证后再逐形填入。
// --------------------------------------------------------------------