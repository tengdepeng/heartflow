// ============================================================
// 古典语引 · 词法形态引擎（梵语不规则动词/根，波次②脚手架）
// 来源：古典语引规划文档 P0-1；建于波次① 拉丁不规则动词引擎（morphology-irregular.ts）同构模式之上。
// 纯函数 + 数据驱动范式表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件，脚手架）：定义梵语动词形态数据模型（Sanskrit* 类型）+ generate/analyze 骨架 + 反向索引机制；
//   权威词形数据（如 √as「是」/ √bhū「成为」/ √vid「知道」/ √kṛ「做」等高频不规则根）留待波次② 后续子切片填充，本文件 SEED 为空。
// 设计差异（相对拉丁/希腊）：梵语独有双数（dual）→ SanskritNumber 含 sg/du/pl；
//   语态按 parasmaipada（他善/主动）/ ātmanepada（自善/中动）/ passive（被动）而非简单 act/pass；
//   时态含 aorist（不定过去，luṅ）；连声(sandhi)子系统为独立后续项（不在本脚手架内）。
//   注意：梵语语法 schema（语气/时态枚举粒度）在填充数据时可能按权威语法（如 Whitney/Pāṇini）细化，本脚手架给合理初值。
// DEFER（波次② 后续子切片）：√as 等高频不规则根 / 10 动词类映射 / 连声(sandhi)子系统 / 罗马化(IAST)入口 / 与 morphology-langs 判别联动。
// ============================================================

export type SanskritPurusha = '1' | '2' | '3' // 人称（puruṣa：1 我/我们、2 你/你们、3 他/他们）
export type SanskritNumber = 'sg' | 'du' | 'pl' // 单/双/复（梵语独有双数）
export type SanskritMood = 'ind' | 'opt' | 'imp' | 'inf' | 'ptc' | 'cond' | 'bened' // 直陈/祈愿/命令/不定式/分词/条件/祝福
export type SanskritVoice = 'para' | 'atm' | 'pass' // 他善(主动)/自善(中动)/被动
export type SanskritTense = 'pres' | 'impf' | 'fut' | 'aor' | 'perf' | 'plup' // 现在/未完/将来/不定过去/完成/过去完成
export type SanskritGender = 'm' | 'f' | 'n'

/** 单个梵语动词形态（已生成或反向解析结果） */
export interface SanskritVerbForm {
  root: string // 动词根（如 as / bhū / vid / kṛ），作为 lemma 真源
  citation: string
  mood: SanskritMood
  voice: SanskritVoice
  tense: SanskritTense
  purusha?: SanskritPurusha
  number?: SanskritNumber
  gender?: SanskritGender
  form: string
  features: string
}

/** 反向还原结果（输入任意变形体 → 定位 root + citation + 语气 + 语态 + 时态） */
export interface SanskritVerbAnalysis {
  root: string
  citation: string
  mood: SanskritMood
  voice: SanskritVoice
  tense: SanskritTense
  purusha?: SanskritPurusha
  number?: SanskritNumber
  gender?: SanskritGender
}

/** 梵语不规则动词/根范式（显式存储，无法规则派生）；波次② 后续子切片填充 */
export interface SanskritVerbParadigm {
  /** 引用形（如 अस् / 罗马化 as），用于展示与查词定位 */
  citation: string
  /** 动词根（如 as），作为 lemma 真源 */
  root: string
  // 各时态/语气/语态的权威范式字段在填充数据时按需在后续切片增量引入（如 presInd / aorInd / presPtc …）
}

export const SANSKRIT_PURUSHA_LABELS: Record<SanskritPurusha, string> = {
  '1': '第一人称',
  '2': '第二人称',
  '3': '第三人称',
}
export const SANSKRIT_NUMBER_LABELS: Record<SanskritNumber, string> = {
  sg: '单数',
  du: '双数',
  pl: '复数',
}
export const SANSKRIT_MOOD_LABELS: Record<SanskritMood, string> = {
  ind: '直陈式',
  opt: '祈愿式',
  imp: '命令式',
  inf: '不定式',
  ptc: '分词',
  cond: '条件式',
  bened: '祝福式',
}
export const SANSKRIT_VOICE_LABELS: Record<SanskritVoice, string> = {
  para: '他善（主动）',
  atm: '自善（中动）',
  pass: '被动',
}
export const SANSKRIT_TENSE_LABELS: Record<SanskritTense, string> = {
  pres: '现在时',
  impf: '未完成时',
  fut: '将来时',
  aor: '不定过去时',
  perf: '完成时',
  plup: '过去完成时',
}
export const SANSKRIT_GENDER_LABELS: Record<SanskritGender, string> = {
  m: '阳性',
  f: '阴性',
  n: '中性',
}

/** 词形种子库（波次② 脚手架：暂为空；后续子切片填充 √as 等权威范式） */
export const SANSKRIT_VERB_SEED: SanskritVerbParadigm[] = []

let sanskritFormIndex: Map<string, SanskritVerbAnalysis> | null = null

function buildSanskritFormIndex(): Map<string, SanskritVerbAnalysis> {
  const idx = new Map<string, SanskritVerbAnalysis>()
  for (const p of SANSKRIT_VERB_SEED) {
    for (const f of generateSanskritVerb(p)) {
      if (!idx.has(f.form)) {
        idx.set(f.form, {
          root: f.root,
          citation: f.citation,
          mood: f.mood,
          voice: f.voice,
          tense: f.tense,
          purusha: f.purusha,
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
export function generateSanskritVerb(entry: SanskritVerbParadigm): SanskritVerbForm[] {
  // TODO（波次② 子切片）：按 entry 的权威范式字段生成各时态/语气/语态形态（先覆盖 √as 现/未完直陈 + 不定式 + 分词）
  void entry
  return []
}

/**
 * 反向还原：输入任意梵语变形体（天城体或 IAST 罗马化），在种子词库内定位 root + 语法属性。
 * 当前 SEED 为空 → 返回 null（骨架；接 √as 等数据后生效）。
 */
export function analyzeSanskritVerb(form: string): SanskritVerbAnalysis | null {
  if (!form) return null
  if (!sanskritFormIndex) sanskritFormIndex = buildSanskritFormIndex()
  return sanskritFormIndex.get(form.trim().toLowerCase()) ?? null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeSanskritVerb） */
export const lookupSanskritVerb = analyzeSanskritVerb
