// ============================================================
// 古典语引 · 词法形态引擎（拉丁语不规则动词，高频核心）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次①切片3，建于切片1（名词）/切片2（规则动词）之上。
// 纯函数 + 数据驱动范式表（不规则词无法规则派生，故用权威范式显式存储）；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 切片3 范围：高频不规则动词「现在时·主动态·直陈式（6 人称）+ 现在不定式 + 现在命令式（2sg/2pl）」。
//   覆盖 sum·esse / possum·posse / eō·īre / ferō·ferre / volō·velle / nōlō·nōlle / mālō·mālle。
// DEFER（后续子切片）：不规则动词其他时态（未完/完/将来）/ 被动态 / 虚拟式 / 古希腊·梵语不规则词 / 易混淆形态标记 UI / 规则录入 UI。
// ============================================================

export type LatinIrregularMood = 'ind' | 'imp' | 'inf'
export type LatinPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'
export type LatinNumber = 'sg' | 'pl'

/** 单个不规则动词形态（已生成或反向解析结果） */
export interface LatinIrregularForm {
  citation: string
  lemma: string
  mood: LatinIrregularMood
  person?: LatinPerson
  number?: LatinNumber
  form: string
  features: string
}

/** 反向还原结果（输入任意变形体 → 定位 citation + 不定式 + 语气 + 人称） */
export interface LatinIrregularAnalysis {
  citation: string
  lemma: string
  mood: LatinIrregularMood
  person?: LatinPerson
  number?: LatinNumber
}

/** 不规则动词范式（显式存储，无法规则派生） */
export interface LatinIrregularParadigm {
  /** 引用形（如 sum），用于展示与查词定位 */
  citation: string
  /** 现在不定式（如 esse），作为 lemma 真源 */
  lemma: string
  /** 现在时·主动态·直陈式 6 人称（1sg/2sg/3sg/1pl/2pl/3pl） */
  presInd: [string, string, string, string, string, string]
  /** 现在命令式（2sg/2pl），部分动词无 */
  presImp?: Partial<Record<'2sg' | '2pl', string>>
  /** 现在不定式 */
  presInf: string
}

export const LATIN_PERSON_LABELS: Record<LatinPerson, string> = {
  '1sg': '第一人称单数',
  '2sg': '第二人称单数',
  '3sg': '第三人称单数',
  '1pl': '第一人称复数',
  '2pl': '第二人称复数',
  '3pl': '第三人称复数',
}

export const LATIN_IRREGULAR_MOOD_LABELS: Record<LatinIrregularMood, string> = {
  ind: '直陈式',
  imp: '命令式',
  inf: '不定式',
}

const PERSONS: LatinPerson[] = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl']
const NUMBERS: LatinNumber[] = ['sg', 'sg', 'sg', 'pl', 'pl', 'pl']

// ---- 内置种子范式（拉丁语最高频不规则动词；后续波次扩数据，不动引擎） ----
export const LATIN_IRREGULAR_VERB_SEED: LatinIrregularParadigm[] = [
  { citation: 'sum', lemma: 'esse', presInd: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'], presImp: { '2sg': 'es', '2pl': 'este' }, presInf: 'esse' },
  { citation: 'possum', lemma: 'posse', presInd: ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt'], presInf: 'posse' },
  { citation: 'eō', lemma: 'īre', presInd: ['eō', 'īs', 'it', 'īmus', 'ītis', 'eunt'], presImp: { '2sg': 'ī', '2pl': 'īte' }, presInf: 'īre' },
  { citation: 'ferō', lemma: 'ferre', presInd: ['ferō', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt'], presImp: { '2sg': 'fer', '2pl': 'ferte' }, presInf: 'ferre' },
  { citation: 'volō', lemma: 'velle', presInd: ['volō', 'vīs', 'vult', 'volumus', 'vultis', 'volunt'], presInf: 'velle' },
  { citation: 'nōlō', lemma: 'nōlle', presInd: ['nōlō', 'nōn vīs', 'nōn vult', 'nōlumus', 'nōn vultis', 'nōlunt'], presImp: { '2sg': 'nōlī', '2pl': 'nōlīte' }, presInf: 'nōlle' },
  { citation: 'mālō', lemma: 'mālle', presInd: ['mālō', 'māvīs', 'māvult', 'mālumus', 'māvultis', 'mālunt'], presInf: 'mālle' },
]

/**
 * 不规则动词形态生成：由范式生成现在时系统全部形态（直陈式 6 人称 + 命令式 + 不定式）并标注语法属性。
 * 纯函数、零副作用、零网络。
 */
export function generateIrregularVerb(p: LatinIrregularParadigm): LatinIrregularForm[] {
  const forms: LatinIrregularForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      citation: p.citation,
      lemma: p.lemma,
      mood: 'ind',
      person,
      number: NUMBERS[i],
      form: p.presInd[i].toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·现在时·主动态·直陈式`,
    })
  }
  if (p.presImp?.['2sg']) {
    forms.push({ citation: p.citation, lemma: p.lemma, mood: 'imp', person: '2sg', number: 'sg', form: p.presImp['2sg'].toLowerCase(), features: '第二人称单数·现在命令式' })
  }
  if (p.presImp?.['2pl']) {
    forms.push({ citation: p.citation, lemma: p.lemma, mood: 'imp', person: '2pl', number: 'pl', form: p.presImp['2pl'].toLowerCase(), features: '第二人称复数·现在命令式' })
  }
  forms.push({ citation: p.citation, lemma: p.lemma, mood: 'inf', form: p.presInf.toLowerCase(), features: '现在不定式' })
  return forms
}

let irrIndex: Map<string, LatinIrregularAnalysis> | null = null

function buildIrrIndex(): Map<string, LatinIrregularAnalysis> {
  const idx = new Map<string, LatinIrregularAnalysis>()
  for (const p of LATIN_IRREGULAR_VERB_SEED) {
    for (const f of generateIrregularVerb(p)) {
      const key = f.form
      if (!idx.has(key)) {
        idx.set(key, {
          citation: f.citation,
          lemma: f.lemma,
          mood: f.mood,
          person: f.person,
          number: f.number,
        })
      }
    }
  }
  return idx
}

/**
 * 反向还原：输入任意变形体（大小写不敏感），在种子范式内定位 citation + 不定式 + 语气 + 人称。
 * 未收录词形返回 null（DEFER：接谷子典权威词库 / 用户词库后可覆盖更广）。
 */
export function analyzeIrregularVerb(form: string): LatinIrregularAnalysis | null {
  if (!form) return null
  if (!irrIndex) irrIndex = buildIrrIndex()
  return irrIndex.get(form.trim().toLowerCase()) ?? null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeIrregularVerb） */
export const lookupIrregularVerb = analyzeIrregularVerb
