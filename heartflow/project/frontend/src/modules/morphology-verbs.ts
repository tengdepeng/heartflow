// ============================================================
// 古典语引 · 词法形态引擎（拉丁语动词，规则动词）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次①切片2，建于切片1（名词五变格）之上。
// 纯函数 + 数据驱动词尾表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 切片2 范围：现在时·主动态·直陈式（praesens·actīvum·indicātīvus），4 变位法 + 第三变位法 -iō 变体，规则动词。
// 切片4 范围：在切片2 之上增补未完成时·主动态·直陈式（imperfectum，全规则派生），4 变位法 + 第三变位法 -iō 变体。
// DEFER（后续子切片）：其他时态（完/过未/将来）/ 被动态 / 虚拟式·命令式 / 不规则动词
//   （sum·esse / posse / ferre / īre / velle·nōlle·mālle / eō）/ 古希腊·梵语动词 / 与三维 FSRS / 磨耳朵联动。
// ============================================================

export type LatinVerbConjugation = 1 | 2 | 3 | 4
export type LatinPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'
export type LatinNumber = 'sg' | 'pl'
export type LatinTense = 'pres' | 'imp'
export type LatinVoice = 'act'
export type LatinMood = 'ind'

/** 单个动词形态（已生成或反向解析结果） */
export interface LatinVerbForm {
  lemma: string
  conjugation: LatinVerbConjugation
  io: boolean
  person: LatinPerson
  number: LatinNumber
  tense: LatinTense
  voice: LatinVoice
  mood: LatinMood
  form: string
  features: string
}

/** 反向还原结果（输入任意变形体 → 定位原形不定式 + 语法属性） */
export interface LatinVerbAnalysis {
  lemma: string
  conjugation: LatinVerbConjugation
  io: boolean
  person: LatinPerson
  number: LatinNumber
  tense: LatinTense
  voice: LatinVoice
  mood: LatinMood
}

/** 词条（生成用；lemma 为现在不定式，如 amāre） */
export interface LatinVerbEntry {
  lemma: string
  conjugation: LatinVerbConjugation
  /** 第三变位法 -iō 变体（如 capere），词尾同 -iō 而非标准第三变位法 */
  io?: boolean
}

export const LATIN_PERSON_LABELS: Record<LatinPerson, string> = {
  '1sg': '第一人称单数',
  '2sg': '第二人称单数',
  '3sg': '第三人称单数',
  '1pl': '第一人称复数',
  '2pl': '第二人称复数',
  '3pl': '第三人称复数',
}

export const LATIN_CONJUGATION_LABELS: Record<LatinVerbConjugation, string> = {
  1: '第一变位法（-āre）',
  2: '第二变位法（-ēre）',
  3: '第三变位法（-ere）',
  4: '第四变位法（-īre）',
}

// ---- 6 人称顺序：1sg/2sg/3sg/1pl/2pl/3pl ----
const PERSONS: LatinPerson[] = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl']
const NUMBERS: LatinNumber[] = ['sg', 'sg', 'sg', 'pl', 'pl', 'pl']

/**
 * 现在时·主动态·直陈式 6 词尾（相对「裸词干」= 去掉不定式词尾后的词干）。
 * 1/2/4 变位法 + 3 变位法标准 + 3 变位法 -iō 变体（io:true）。
 */
type EndingRow = [string, string, string, string, string, string]
const PRES_ACT_IND_ENDINGS: Record<LatinVerbConjugation, EndingRow> = {
  // amāre: am + ō/ās/at/āmus/ātis/ant → amō/ amās/ amat/ amāmus/ amātis/ amant
  1: ['ō', 'ās', 'at', 'āmus', 'ātis', 'ant'],
  // monēre: mon + eō/ēs/et/ēmus/ētis/ent → moneō/ monēs/ monet/ monēmus/ monētis/ monent
  2: ['eō', 'ēs', 'et', 'ēmus', 'ētis', 'ent'],
  // regere: reg + ō/is/it/imus/itis/unt → regō/ regis/ regit/ regimus/ regitis/ regunt
  3: ['ō', 'is', 'it', 'imus', 'itis', 'unt'],
  // audīre: aud + iō/īs/it/īmus/ītis/iunt → audiō/ audīs/ audit/ audīmus/ audītis/ audiunt
  4: ['iō', 'īs', 'it', 'īmus', 'ītis', 'iunt'],
}
// 第三变位法 -iō 变体（capere: cap + iō/is/it/imus/itis/iunt → capiō/ capis/ capit/ capimus/ capitis/ capiunt）
const PRES_ACT_IND_ENDINGS_IO: EndingRow = ['iō', 'is', 'it', 'imus', 'itis', 'iunt']

function featureLabel(p: LatinPerson): string {
  return `${LATIN_PERSON_LABELS[p]}·现在时·主动态·直陈式`
}

function bareStem(lemma: string, conjugation: LatinVerbConjugation): string {
  // 去掉不定式词尾得到裸词干（amāre→am / monēre→mon / regere→reg / audīre→aud）
  const end: Record<LatinVerbConjugation, string> = { 1: 'āre', 2: 'ēre', 3: 'ere', 4: 'īre' }
  const suffix = end[conjugation]
  const low = lemma.toLowerCase()
  if (low.endsWith(suffix)) return lemma.slice(0, lemma.length - suffix.length)
  // 退化容错：未识别词尾则原样返回（不应发生于合规种子词库）
  return lemma
}

/**
 * 动词形态生成：由词条生成现在时·主动态·直陈式全部 6 人称形态并标注语法属性。
 * 纯函数、零副作用、零网络。
 */
export function generateLatinVerb(entry: LatinVerbEntry): LatinVerbForm[] {
  const endings = entry.io ? PRES_ACT_IND_ENDINGS_IO : PRES_ACT_IND_ENDINGS[entry.conjugation]
  const stem = bareStem(entry.lemma, entry.conjugation)
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    const form = (stem + endings[i]).toLowerCase()
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense: 'pres',
      voice: 'act',
      mood: 'ind',
      form,
      features: featureLabel(person),
    })
  }
  return forms
}

type ImpRow = [string, string, string, string, string, string]
/**
 * 未完成时·主动态·直陈式（imperfectum·actīvum·indicātīvus）6 人称完整「标记+人称词尾」。
 * 拉丁未完成时为全规则时态：标记 = 主题元音 + b（1st āb / 2nd ēb）/ 无主题元音则补 ēb（3rd）/ ēb 前再插 i（3rd -iō、4th īēb）。
 * 词尾长短音依权威范式（Wiktionary 古典拉丁）：amābam·amābās·amābat·amābāmus·amābātis·amābant。
 */
const IMP_ENDINGS: Record<LatinVerbConjugation, ImpRow> = {
  1: ['ābam', 'ābās', 'ābat', 'ābāmus', 'ābātis', 'ābant'],
  2: ['ēbam', 'ēbās', 'ēbat', 'ēbāmus', 'ēbātis', 'ēbant'],
  3: ['ēbam', 'ēbās', 'ēbat', 'ēbāmus', 'ēbātis', 'ēbant'],
  4: ['iēbam', 'iēbās', 'iēbat', 'iēbāmus', 'iēbātis', 'iēbant'],
}
const IMP_ENDINGS_IO: ImpRow = ['iēbam', 'iēbās', 'iēbat', 'iēbāmus', 'iēbātis', 'iēbant']

/**
 * 动词未完成时形态生成：由词条派生未完成时·主动态·直陈式全部 6 人称形态并标注语法属性。
 * 纯函数、零副作用、零网络。
 */
export function generateLatinVerbImperfect(entry: LatinVerbEntry): LatinVerbForm[] {
  const endings = entry.io ? IMP_ENDINGS_IO : IMP_ENDINGS[entry.conjugation]
  const stem = bareStem(entry.lemma, entry.conjugation)
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    const form = (stem + endings[i]).toLowerCase()
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense: 'imp',
      voice: 'act',
      mood: 'ind',
      form,
      features: `${LATIN_PERSON_LABELS[person]}·未完成时·主动态·直陈式`,
    })
  }
  return forms
}

// ---- 内置种子词库（拉丁语常用规则动词，覆盖 4 变位法 + 第三变位法 -iō 变体；后续波次扩数据） ----
export const LATIN_VERB_SEED_LEXICON: LatinVerbEntry[] = [
  { lemma: 'amāre', conjugation: 1 }, // 爱
  { lemma: 'monēre', conjugation: 2 }, // 警告
  { lemma: 'regere', conjugation: 3 }, // 统治
  { lemma: 'capere', conjugation: 3, io: true }, // 取
  { lemma: 'audīre', conjugation: 4 }, // 听
]

let verbIndex: Map<string, LatinVerbAnalysis> | null = null

function buildVerbIndex(): Map<string, LatinVerbAnalysis> {
  const idx = new Map<string, LatinVerbAnalysis>()
  for (const entry of LATIN_VERB_SEED_LEXICON) {
    for (const f of [...generateLatinVerb(entry), ...generateLatinVerbImperfect(entry)]) {
      if (!idx.has(f.form)) {
        idx.set(f.form, {
          lemma: f.lemma,
          conjugation: f.conjugation,
          io: f.io,
          person: f.person,
          number: f.number,
          tense: f.tense,
          voice: f.voice,
          mood: f.mood,
        })
      }
    }
  }
  return idx
}

/**
 * 反向还原：输入任意变形体（大小写不敏感），在种子词库内定位原形不定式 + 语法属性。
 * 未收录词形返回 null（DEFER：接谷子典权威词库 / 用户词库后可覆盖更广）。
 */
export function analyzeLatinVerb(form: string): LatinVerbAnalysis | null {
  if (!form) return null
  if (!verbIndex) verbIndex = buildVerbIndex()
  return verbIndex.get(form.trim().toLowerCase()) ?? null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeLatinVerb） */
export const lookupLatinVerb = analyzeLatinVerb
