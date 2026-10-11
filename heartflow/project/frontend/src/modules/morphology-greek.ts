// ============================================================
// 古典语引 · 词法形态引擎（古希腊语不规则动词，波次②脚手架）
// 来源：古典语引规划文档 P0-1；建于波次① 拉丁不规则动词引擎（morphology-irregular.ts）同构模式之上。
// 纯函数 + 数据驱动范式表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件，脚手架）：定义古希腊语动词形态数据模型（Greek* 类型）+ generate/analyze 骨架 + 反向索引机制；
//   权威词形数据（如 εἰμί「是」的现/未完直陈、不定式、分词等）留待波次② 后续子切片填充，本文件 SEED 为空。
// 设计差异（相对拉丁）：古希腊语多 optative 语气（祈愿式）、middle/passive 语态、aorist（不定过去）时态；
//   故 GreekMood / GreekVoice / GreekTense 为希腊原生维度，不沿用拉丁枚举。
// DEFER（波次② 后续子切片）：εἰμί 等高频不规则动词 / mi-动词（εἶμι·φημί·δίδωμι） / 异相动词（δύναμαι·οἶδα） /
//   与 morphology-langs 判别联动 / 罗马化转写入口（本文件仅处理原生希腊字母）。
// ============================================================

export type GreekPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'
export type GreekNumber = 'sg' | 'pl'
export type GreekMood = 'ind' | 'sub' | 'opt' | 'imp' | 'inf' | 'ptc' // 直陈/虚拟/祈愿/命令/不定式/分词
export type GreekVoice = 'act' | 'mid' | 'pass' // 主动/中动/被动
export type GreekTense = 'pres' | 'impf' | 'fut' | 'aor' | 'perf' | 'plup' // 现在/未完/将来/不定过去/完成/过去完成
export type GreekGender = 'm' | 'f' | 'n'

/** 单个古希腊语动词形态（已生成或反向解析结果） */
export interface GreekVerbForm {
  citation: string
  lemma: string
  mood: GreekMood
  voice: GreekVoice
  tense: GreekTense
  person?: GreekPerson
  number?: GreekNumber
  gender?: GreekGender
  form: string
  features: string
}

/** 反向还原结果（输入任意变形体 → 定位 citation + lemma + 语气 + 语态 + 时态） */
export interface GreekVerbAnalysis {
  citation: string
  lemma: string
  mood: GreekMood
  voice: GreekVoice
  tense: GreekTense
  person?: GreekPerson
  number?: GreekNumber
  gender?: GreekGender
}

/** 古希腊语不规则动词范式（显式存储，无法规则派生）；波次② 后续子切片填充 */
export interface GreekVerbParadigm {
  /** 引用形（如 εἰμί），用于展示与查词定位 */
  citation: string
  /** 现在不定式（如 εἶναι），作为 lemma 真源 */
  lemma: string
  // 各时态/语气/语态的权威范式字段在填充数据时按需在后续切片增量引入（如 presInd / aorInd / presInf / presPtc …）
}

export const GREEK_PERSON_LABELS: Record<GreekPerson, string> = {
  '1sg': '第一人称单数',
  '2sg': '第二人称单数',
  '3sg': '第三人称单数',
  '1pl': '第一人称复数',
  '2pl': '第二人称复数',
  '3pl': '第三人称复数',
}
export const GREEK_MOOD_LABELS: Record<GreekMood, string> = {
  ind: '直陈式',
  sub: '虚拟式',
  opt: '祈愿式',
  imp: '命令式',
  inf: '不定式',
  ptc: '分词',
}
export const GREEK_VOICE_LABELS: Record<GreekVoice, string> = {
  act: '主动',
  mid: '中动',
  pass: '被动',
}
export const GREEK_TENSE_LABELS: Record<GreekTense, string> = {
  pres: '现在时',
  impf: '未完成时',
  fut: '将来时',
  aor: '不定过去时',
  perf: '完成时',
  plup: '过去完成时',
}
export const GREEK_GENDER_LABELS: Record<GreekGender, string> = {
  m: '阳性',
  f: '阴性',
  n: '中性',
}

/** 词形种子库（波次② 脚手架：暂为空；后续子切片填充 εἰμί 等权威范式） */
export const GREEK_VERB_SEED: GreekVerbParadigm[] = []

let greekFormIndex: Map<string, GreekVerbAnalysis> | null = null

function buildGreekFormIndex(): Map<string, GreekVerbAnalysis> {
  const idx = new Map<string, GreekVerbAnalysis>()
  for (const p of GREEK_VERB_SEED) {
    for (const f of generateGreekVerb(p)) {
      if (!idx.has(f.form)) {
        idx.set(f.form, {
          citation: f.citation,
          lemma: f.lemma,
          mood: f.mood,
          voice: f.voice,
          tense: f.tense,
          person: f.person,
          number: f.number,
          gender: f.gender,
        })
      }
    }
  }
  return idx
}

/**
 * 形态生成：由词条生成全部形态。当前 SEED 为空 → 返回 []（骨架；后续子切片填充数据后即产出真实词形）。
 * 纯函数、零副作用、零网络。
 */
export function generateGreekVerb(entry: GreekVerbParadigm): GreekVerbForm[] {
  // TODO（波次② 子切片）：按 entry 的权威范式字段生成各时态/语气/语态形态（先覆盖 εἰμί 现/未完直陈 + 不定式 + 分词）
  void entry
  return []
}

/**
 * 反向还原：输入任意古希腊语变形体（原生希腊字母），在种子词库内定位原形 + 语法属性。
 * 当前 SEED 为空 → 返回 null（骨架；接 εἰμί 等数据后生效）。
 */
export function analyzeGreekVerb(form: string): GreekVerbAnalysis | null {
  if (!form) return null
  if (!greekFormIndex) greekFormIndex = buildGreekFormIndex()
  return greekFormIndex.get(form.trim().toLowerCase()) ?? null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeGreekVerb） */
export const lookupGreekVerb = analyzeGreekVerb
