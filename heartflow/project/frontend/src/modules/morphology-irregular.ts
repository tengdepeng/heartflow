// ============================================================
// 古典语引 · 词法形态引擎（拉丁语不规则动词，高频核心）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次①切片3，建于切片1（名词）/切片2（规则动词）之上。
// 纯函数 + 数据驱动范式表（不规则词无法规则派生，故用权威范式显式存储）；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 切片3 范围：高频不规则动词「现在时·主动态·直陈式（6 人称）+ 现在不定式 + 现在命令式（2sg/2pl）」。
//   覆盖 sum·esse / possum·posse / eō·īre / ferō·ferre / volō·velle / nōlō·nōlle / mālō·mālle。
// 切片3b 范围：在切片3 之上把「未完成时·将来时·主动态·直陈式」接上——先覆盖最高频的 sum·esse
//   （其 eram/erō 范式同时经下文的 SUM_AUX_FORMS 导出供被动态完成时系统复用，与 verbs 文件同源；
//   这一处重复待「不规则全时态」子切片做通后并入统一范式表）。
// 切片3c 范围：把其余 6 动词（possum/eō/ferō/volō/nōlō/mālō）的未完成时/将来时 主动直陈也接上，
//   完成不规则动词「直陈式三时态（现/未完/将来）」维度（与规则动词切片2/4/6 对齐）；范式独立存储
//   （这 6 动词的未完/将来不规则，无法由现在时派生，故显式填 impInd/futInd）。缺字段则静默跳过（预留后续 Greek/Sanskrit）。
// 切片3d 范围：在切片3c 之上把「完成时系统（完成时·过去完成时·将来完成时）·主动态·直陈式」接上，
//   完成不规则动词「直陈式六时态」维度（与规则动词切片5 对齐）；复用切片5 的 PERF/PLUP/FUTPERF 词尾，
//   各动词显式存 `perfStem`（fu-/potu-/i-/tul-/volu-/nōlu-/mālu-，第三主要部分去尾 -ī，无法派生）。缺 perfStem 静默跳过。
// DEFER（后续子切片）：不规则动词被动态 + 虚拟式 / 古希腊·梵语不规则词 / 易混淆形态标记 UI / 规则录入 UI。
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
  /** 未完成时·主动态·直陈式 6 人称（切片3b 引入；缺省则该动词不参与，静默跳过） */
  impInd?: [string, string, string, string, string, string]
  /** 将来时·主动态·直陈式 6 人称（切片3b 引入；缺省则该动词不参与，静默跳过） */
  futInd?: [string, string, string, string, string, string]
  /** 完成时系统词干（切片3d 引入；第三主要部分去尾 -ī，如 sum→fu / ferō→tul；缺省则该动词不参与完成时系统，静默跳过） */
  perfStem?: string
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

// 完成时系统词尾（切片3d；与 morphology-verbs.ts 切片5 同口径：第三主要部分去尾 -ī 得词干后拼接）
const PERF_ENDINGS: string[] = ['ī', 'istī', 'it', 'imus', 'istis', 'ērunt']
const PLUP_ENDINGS: string[] = ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant']
const FUTPERF_ENDINGS: string[] = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint']

// ---- 内置种子范式（拉丁语最高频不规则动词；后续波次扩数据，不动引擎） ----
export const LATIN_IRREGULAR_VERB_SEED: LatinIrregularParadigm[] = [
  { citation: 'sum', lemma: 'esse', presInd: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'], presImp: { '2sg': 'es', '2pl': 'este' }, presInf: 'esse', impInd: ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'], futInd: ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'], perfStem: 'fu' },
  { citation: 'possum', lemma: 'posse', presInd: ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt'], presInf: 'posse', impInd: ['poteram', 'poterās', 'poterat', 'poterāmus', 'poterātis', 'poterant'], futInd: ['poterō', 'poteris', 'poterit', 'poterimus', 'poteritis', 'poterunt'], perfStem: 'potu' },
  { citation: 'eō', lemma: 'īre', presInd: ['eō', 'īs', 'it', 'īmus', 'ītis', 'eunt'], presImp: { '2sg': 'ī', '2pl': 'īte' }, presInf: 'īre', impInd: ['ībam', 'ībās', 'ībat', 'ībāmus', 'ībātis', 'ībant'], futInd: ['ībō', 'ībis', 'ībit', 'ībimus', 'ībitis', 'ībunt'], perfStem: 'i' },
  { citation: 'ferō', lemma: 'ferre', presInd: ['ferō', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt'], presImp: { '2sg': 'fer', '2pl': 'ferte' }, presInf: 'ferre', impInd: ['ferēbam', 'ferēbās', 'ferēbat', 'ferēbāmus', 'ferēbātis', 'ferēbant'], futInd: ['feram', 'ferēs', 'feret', 'ferēmus', 'ferētis', 'ferent'], perfStem: 'tul' },
  { citation: 'volō', lemma: 'velle', presInd: ['volō', 'vīs', 'vult', 'volumus', 'vultis', 'volunt'], presInf: 'velle', impInd: ['volēbam', 'volēbās', 'volēbat', 'volēbāmus', 'volēbātis', 'volēbant'], futInd: ['volam', 'volēs', 'volet', 'volēmus', 'volētis', 'volent'], perfStem: 'volu' },
  { citation: 'nōlō', lemma: 'nōlle', presInd: ['nōlō', 'nōn vīs', 'nōn vult', 'nōlumus', 'nōn vultis', 'nōlunt'], presImp: { '2sg': 'nōlī', '2pl': 'nōlīte' }, presInf: 'nōlle', impInd: ['nōlēbam', 'nōlēbās', 'nōlēbat', 'nōlēbāmus', 'nōlēbātis', 'nōlēbant'], futInd: ['nōlam', 'nōlēs', 'nōlet', 'nōlēmus', 'nōlētis', 'nōlent'], perfStem: 'nōlu' },
  { citation: 'mālō', lemma: 'mālle', presInd: ['mālō', 'māvīs', 'māvult', 'mālumus', 'māvultis', 'mālunt'], presInf: 'mālle', impInd: ['mālēbam', 'mālēbās', 'mālēbat', 'mālēbāmus', 'mālēbātis', 'mālēbant'], futInd: ['mālam', 'mālēs', 'mālet', 'mālēmus', 'mālētis', 'mālent'], perfStem: 'mālu' },
]

/**
 * 不规则动词形态生成：由范式生成现在时系统全部形态（直陈式 6 人称 + 命令式 + 不定式）并标注语法属性。
 * 纯函数、零副作用、零网络。
 */
export function generateIrregularVerb(p: LatinIrregularParadigm): LatinIrregularForm[] {
  const forms: LatinIrregularForm[] = []
  if (p.impInd) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'ind',
        person,
        number: NUMBERS[i],
        form: p.impInd[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·未完成时·主动态·直陈式`,
      })
    }
  }
  if (p.futInd) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'ind',
        person,
        number: NUMBERS[i],
        form: p.futInd[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·将来时·主动态·直陈式`,
      })
    }
  }
  // 完成时系统（切片3d）：置于 presInd 之前，保障 presInd 最后写入使 indMap(sum)['1sg']==='sum' 不破
  if (p.perfStem) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'ind',
        person,
        number: NUMBERS[i],
        form: (p.perfStem + PERF_ENDINGS[i]).toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·完成时·主动态·直陈式`,
      })
    }
  }
  if (p.perfStem) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'ind',
        person,
        number: NUMBERS[i],
        form: (p.perfStem + PLUP_ENDINGS[i]).toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·过去完成时·主动态·直陈式`,
      })
    }
  }
  if (p.perfStem) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'ind',
        person,
        number: NUMBERS[i],
        form: (p.perfStem + FUTPERF_ENDINGS[i]).toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·将来完成时·主动态·直陈式`,
      })
    }
  }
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
// ============================================================
// sum（esse）作助动词：现在时 / 未完成时 / 将来时 6 人称形式
// 用途：被动态完成时系统的「完成时被动分词 + sum」分析形式合成（由 morphology-verbs.ts 引入）。
// 权威范式（Wiktionary / orbilat 古典拉丁）：
//   现在时   sum / es / est / sumus / estis / sunt
//   未完成时 eram / erās / erat / erāmus / erātis / erant
//   将来时   erō / eris / erit / erimus / eritis / erint
// 注：现在时形式与切片3 的 'sum' 词条 presInd 同源；此处仅为跨模块复用而显式导出。
//    DEFER：未来「不规则动词全时态」子切片做通后可把这三时态并入统一范式表。
// ============================================================
export const SUM_AUX_TENSES = ['pres', 'imp', 'fut'] as const
export type LatinAuxTense = (typeof SUM_AUX_TENSES)[number]
export const SUM_AUX_FORMS: Record<LatinAuxTense, readonly string[]> = {
  pres: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'],
  imp: ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'],
  fut: ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'],
}

export const lookupIrregularVerb = analyzeIrregularVerb
