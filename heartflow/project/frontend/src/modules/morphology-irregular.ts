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
// 切片3e 范围：在切片3d 之上把「被动态·完成时系统（完成时·过去完成时·将来完成时）·分词 + sum 分析形式」接上，
//   复用切片7b 机制与本文件已导出的 SUM_AUX_FORMS（助动词 sum 三时态）；完成不规则动词「被动态完成时」维度（与规则动词切片7b 对齐）。
//   仅 eō(ītus)/ferō(lātus) 真有被动分词，sum/possum/volō/nōlō/mālō 无被动分词 → 静默跳过（与切片7b 同口径：缺 passiveParticipleStem 跳过）。
//   分词随主语性数变，采用全 3 性别 × 2 数粒度（m·f·n × sg·pl），阴性单数(īta)与中性复数(īta)同形按 sg 外层 f 先入解析为阴性单数。
// 切片3f 范围：在切片3e 之上把「现在虚拟式（mood='sub', tense='pres'）·6 人称」接上，对称切片8 规则动词现在虚拟式；
//   不规则动词虚拟式不可规则派生，故像切片3 那样显式存储权威范式 `presSub`（sim/sīs/sit… possum→possim… eam… feram… velim… nōlim… mālim）。
//   拉丁固有歧义：ferō 的 feram 既是将来时 1sg 直陈又是现在虚拟式 1sg（同形）；生成顺序置 presSub 于 presInd 之后、futInd 之后，
//   使 feram(将来直陈) 先入反向索引，虚拟式 feram 经 buildIrrIndex 的 if(!idx.has) 跳过（仅生成层存在），直陈优先于虚拟式。
// 切片3g 范围：在切片3f 之上把「未完成虚拟式（mood='sub', tense='imp'）·6 人称」接上，对称切片8b 规则动词未完成虚拟式；
//   拉丁语未完成虚拟式 = 现在不定式词干（去 -re）+ rē 主题词尾（rem/rēs/ret/rēmus/rētis/rent），全变位法统一，无 c12/c34 分野（区别于现在虚拟式）。
//   不规则动词同样不可规则派生，故显式存储权威范式 `impSub`（essem… possem… īrem… ferrem… vellem… nōllem… māllem）；
//   7 动词范式无跨动词/跨时态同形冲突（essem≠eram、ferrem≠ferēbam、īrem≠ībam 等），索引无需优先级处理。
// 切片3h 范围：在切片3g 之上把「完成时虚拟式（mood='sub', tense='perf'）+ 过去完成时虚拟式（mood='sub', tense='plup'）·各 6 人称」接上，对称切片5 完成时系统；
//   拉丁语虚拟式仅四时态（现/未完/完成/过去完成），无将来完成时虚拟式。不规则动词虚拟式不可规则派生（eō 的 issem 收缩形无法由 perfStem 规则派生），
//   故像切片3/3f/3g 那样显式存储权威范式 `perfSubj`/`plupSubj`（fuerim/fuerint… potuerim/potuissem/ierim/issem/tulerim/tulissem…），与规则动词切片5 同口径。
//   拉丁固有歧义：7 动词范式无跨动词/跨时态同形冲突（fuerim≠fuī 直陈、ierim≠īrem 未完虚拟、tulerim≠tulit 直陈），反向索引无需优先级处理。
// 切片3i 范围：在切片3e（被动态·完成时系统 分析形式 分词+sum 直陈）之上，把「被动态完成时虚拟式（mood='sub', voice='pass', tense='perf'）+ 被动态过去完成时虚拟式（tense='plup'）」接上；
//   对称切片7b/3e 的「分词 + sum 助动词」机制，但助动词取 sum 的虚拟式（而非直陈 SUM_AUX_FORMS）：完成时被动 = 分词 + sum 现在虚拟式（sim/sīs/sit…），过去完成时被动 = 分词 + sum 未完成虚拟式（essem/essēs…）。
//   仅 eō(ītus)/ferō(lātus) 真有被动分词（切片3e 口径），sum/possum/volō/nōlō/mālō 无被动分词 → 静默跳过。复用 sum 种子 presSub/impSub 作助动词，机械派生，无同形冲突（ītus sim 与 ītus sum 直陈不同词）。
//   收尾动词侧波次①（动词虚拟式四时态 + 被动态完成时虚拟式均已做满；与规则动词切片7b 同源）。
// DEFER（后续子切片）：古希腊·梵语不规则词 / 易混淆形态标记 UI / 规则录入 UI / 与三维 FSRS·磨耳朵联动。
// ============================================================

export type LatinIrregularMood = 'ind' | 'imp' | 'inf' | 'ptc' | 'sub'
export type LatinPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'
export type LatinNumber = 'sg' | 'pl'

/** 单个不规则动词形态（已生成或反向解析结果） */
export interface LatinIrregularForm {
  citation: string
  lemma: string
  mood: LatinIrregularMood
  person?: LatinPerson
  number?: LatinNumber
  gender?: LatinIrregularGender
  voice?: 'act' | 'pass'
  tense?: 'pres' | 'imp' | 'fut' | 'perf' | 'plup' | 'futperf'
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
  gender?: LatinIrregularGender
  voice?: 'act' | 'pass'
  tense?: 'pres' | 'imp' | 'fut' | 'perf' | 'plup' | 'futperf'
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
  /** 完成时被动分词词干（切片3e 引入；第四主要部分去尾 -us，如 eō→īt / ferō→lāt；缺省则该动词不参与被动态完成时系统，静默跳过） */
  /** 现在虚拟式 6 人称（切片3f 引入；与规则动词切片8 对称；缺省则该动词不参与虚拟式，静默跳过） */
  presSub?: [string, string, string, string, string, string]
  /** 未完成虚拟式 6 人称（切片3g 引入；与规则动词切片8b 对称；缺省则该动词不参与未完成虚拟式，静默跳过） */
  impSub?: [string, string, string, string, string, string]
  /** 完成时虚拟式 6 人称（切片3h 引入；与规则动词切片5 对称；缺省则该动词不参与完成时虚拟式，静默跳过） */
  perfSubj?: [string, string, string, string, string, string]
  /** 过去完成时虚拟式 6 人称（切片3h 引入；与规则动词切片5/切片3d 对称；缺省则该动词不参与过去完成时虚拟式，静默跳过） */
  plupSubj?: [string, string, string, string, string, string]
  passiveParticipleStem?: string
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
  ptc: '分词',
  sub: '虚拟式',
}

// 性别（被动态分词/分析形式随主语性数变；与 morphology-verbs.ts 切片7b 同源口径，本地定义避免跨模块运行期循环依赖）
export type LatinIrregularGender = 'm' | 'f' | 'n'
export const LATIN_IRREGULAR_GENDER_LABELS: Record<LatinIrregularGender, string> = {
  m: '阳性',
  f: '阴性',
  n: '中性',
}
// 完成时被动分词主格词尾（性别 × 数）：阳性 sg -us / pl -ī；阴性 sg -a / pl -ae；中性 sg -um / pl -a
const PPP_NOM: Record<LatinIrregularGender, Record<LatinNumber, string>> = {
  m: { sg: 'us', pl: 'ī' },
  f: { sg: 'a', pl: 'ae' },
  n: { sg: 'um', pl: 'a' },
}
const IRREG_GENDERS: LatinIrregularGender[] = ['m', 'f', 'n']
const PARTICIPLE_NUMBERS: LatinNumber[] = ['sg', 'pl']
// 被动态完成时三时态 → 所搭配的助动词 sum 时态（与切片7b PASSIVE_PERFECT_AUX 同源）
const PASSIVE_PERFECT_AUX: Record<'perf' | 'plup' | 'futperf', 'pres' | 'imp' | 'fut'> = {
  perf: 'pres',
  plup: 'imp',
  futperf: 'fut',
}
const PASSIVE_PERFECT_TENSE_LABELS: Record<'perf' | 'plup' | 'futperf', string> = {
  perf: '完成时',
  plup: '过去完成时',
  futperf: '将来完成时',
}

const PERSONS: LatinPerson[] = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl']
const NUMBERS: LatinNumber[] = ['sg', 'sg', 'sg', 'pl', 'pl', 'pl']

// 完成时系统词尾（切片3d；与 morphology-verbs.ts 切片5 同口径：第三主要部分去尾 -ī 得词干后拼接）
const PERF_ENDINGS: string[] = ['ī', 'istī', 'it', 'imus', 'istis', 'ērunt']
const PLUP_ENDINGS: string[] = ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant']
const FUTPERF_ENDINGS: string[] = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint']

// ---- 内置种子范式（拉丁语最高频不规则动词；后续波次扩数据，不动引擎） ----
export const LATIN_IRREGULAR_VERB_SEED: LatinIrregularParadigm[] = [
  { citation: 'sum', lemma: 'esse', presInd: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'], presImp: { '2sg': 'es', '2pl': 'este' }, presInf: 'esse', impInd: ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'], futInd: ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'], perfStem: 'fu', presSub: ['sim', 'sīs', 'sit', 'sīmus', 'sītis', 'sint'], impSub: ['essem', 'essēs', 'esset', 'essēmus', 'essētis', 'essent'], perfSubj: ['fuerim', 'fuerīs', 'fuerit', 'fuerīmus', 'fuerītis', 'fuerint'], plupSubj: ['fuissem', 'fuissēs', 'fuisset', 'fuissēmus', 'fuissētis', 'fuissent'] },
  { citation: 'possum', lemma: 'posse', presInd: ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt'], presInf: 'posse', impInd: ['poteram', 'poterās', 'poterat', 'poterāmus', 'poterātis', 'poterant'], futInd: ['poterō', 'poteris', 'poterit', 'poterimus', 'poteritis', 'poterunt'], perfStem: 'potu', presSub: ['possim', 'possīs', 'possit', 'possīmus', 'possītis', 'possint'], impSub: ['possem', 'possēs', 'posset', 'possēmus', 'possētis', 'possent'], perfSubj: ['potuerim', 'potuerīs', 'potuerit', 'potuerīmus', 'potuerītis', 'potuerint'], plupSubj: ['potuissem', 'potuissēs', 'potuisset', 'potuissēmus', 'potuissētis', 'potuissent'] },
  { citation: 'eō', lemma: 'īre', presInd: ['eō', 'īs', 'it', 'īmus', 'ītis', 'eunt'], presImp: { '2sg': 'ī', '2pl': 'īte' }, presInf: 'īre', impInd: ['ībam', 'ībās', 'ībat', 'ībāmus', 'ībātis', 'ībant'], futInd: ['ībō', 'ībis', 'ībit', 'ībimus', 'ībitis', 'ībunt'], perfStem: 'i', passiveParticipleStem: 'īt', presSub: ['eam', 'eās', 'eat', 'eāmus', 'eātis', 'eant'], impSub: ['īrem', 'īrēs', 'īret', 'īrēmus', 'īrētis', 'īrent'], perfSubj: ['ierim', 'ierīs', 'ierit', 'ierīmus', 'ierītis', 'ierint'], plupSubj: ['issem', 'issēs', 'isset', 'issēmus', 'issētis', 'issent'] },
  { citation: 'ferō', lemma: 'ferre', presInd: ['ferō', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt'], presImp: { '2sg': 'fer', '2pl': 'ferte' }, presInf: 'ferre', impInd: ['ferēbam', 'ferēbās', 'ferēbat', 'ferēbāmus', 'ferēbātis', 'ferēbant'], futInd: ['feram', 'ferēs', 'feret', 'ferēmus', 'ferētis', 'ferent'], perfStem: 'tul', passiveParticipleStem: 'lāt', presSub: ['feram', 'ferās', 'ferat', 'ferāmus', 'ferātis', 'ferant'], impSub: ['ferrem', 'ferrēs', 'ferret', 'ferrēmus', 'ferrētis', 'ferrent'], perfSubj: ['tulerim', 'tulerīs', 'tulerit', 'tulerīmus', 'tulerītis', 'tulerint'], plupSubj: ['tulissem', 'tulissēs', 'tulisset', 'tulissēmus', 'tulissētis', 'tulissent'] },
  { citation: 'volō', lemma: 'velle', presInd: ['volō', 'vīs', 'vult', 'volumus', 'vultis', 'volunt'], presInf: 'velle', impInd: ['volēbam', 'volēbās', 'volēbat', 'volēbāmus', 'volēbātis', 'volēbant'], futInd: ['volam', 'volēs', 'volet', 'volēmus', 'volētis', 'volent'], perfStem: 'volu', presSub: ['velim', 'velīs', 'velit', 'velīmus', 'velītis', 'velint'], impSub: ['vellem', 'vellēs', 'vellet', 'vellēmus', 'vellētis', 'vellent'], perfSubj: ['voluerim', 'voluerīs', 'voluerit', 'voluerīmus', 'voluerītis', 'voluerint'], plupSubj: ['voluissem', 'voluissēs', 'voluisset', 'voluissēmus', 'voluissētis', 'voluissent'] },
  { citation: 'nōlō', lemma: 'nōlle', presInd: ['nōlō', 'nōn vīs', 'nōn vult', 'nōlumus', 'nōn vultis', 'nōlunt'], presImp: { '2sg': 'nōlī', '2pl': 'nōlīte' }, presInf: 'nōlle', impInd: ['nōlēbam', 'nōlēbās', 'nōlēbat', 'nōlēbāmus', 'nōlēbātis', 'nōlēbant'], futInd: ['nōlam', 'nōlēs', 'nōlet', 'nōlēmus', 'nōlētis', 'nōlent'], perfStem: 'nōlu', presSub: ['nōlim', 'nōlīs', 'nōlit', 'nōlīmus', 'nōlītis', 'nōlint'], impSub: ['nōllem', 'nōllēs', 'nōllet', 'nōllēmus', 'nōllētis', 'nōllent'], perfSubj: ['nōluerim', 'nōluerīs', 'nōluerit', 'nōluerīmus', 'nōluerītis', 'nōluerint'], plupSubj: ['nōluissem', 'nōluissēs', 'nōluisset', 'nōluissēmus', 'nōluissētis', 'nōluissent'] },
  { citation: 'mālō', lemma: 'mālle', presInd: ['mālō', 'māvīs', 'māvult', 'mālumus', 'māvultis', 'mālunt'], presInf: 'mālle', impInd: ['mālēbam', 'mālēbās', 'mālēbat', 'mālēbāmus', 'mālēbātis', 'mālēbant'], futInd: ['mālam', 'mālēs', 'mālet', 'mālēmus', 'mālētis', 'mālent'], perfStem: 'mālu', presSub: ['mālim', 'mālīs', 'mālit', 'mālīmus', 'mālītis', 'mālint'], impSub: ['māllem', 'māllēs', 'māllet', 'māllēmus', 'māllētis', 'māllent'], perfSubj: ['māluerim', 'māluerīs', 'māluerit', 'māluerīmus', 'māluerītis', 'māluerint'], plupSubj: ['māluissem', 'māluissēs', 'māluisset', 'māluissēmus', 'māluissētis', 'māluissent'] },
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
  // 完成时虚拟式（切片3h）：mood='sub' tense='perf' 6 人称；对称切片5 完成时系统。
  // 不规则动词虚拟式不可规则派生（eō 的 issem 等无法由 perfStem 规则派生），故像 presSub/impSub 那样显式存储权威范式 `perfSubj`。
  // 无同形冲突，索引无需优先级；置于 presInd 之前（与切片3d 直陈完成时同口径）。
  if (p.perfSubj) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'sub',
        tense: 'perf',
        person,
        number: NUMBERS[i],
        form: p.perfSubj[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·完成时·虚拟式`,
      })
    }
  }
  // 过去完成时虚拟式（切片3h）：mood='sub' tense='plup' 6 人称；对称切片3d pluperfect 直陈 -eram。
  // 同样显式存储 `plupSubj`（eō 的 issem 收缩形无法由 perfStem 派生）。
  if (p.plupSubj) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'sub',
        tense: 'plup',
        person,
        number: NUMBERS[i],
        form: p.plupSubj[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·过去完成时·虚拟式`,
      })
    }
  }
  // 被动态·完成时系统（切片3e）：复用切片7b 机制 + 本文件已导出的 SUM_AUX_FORMS
  // 置于 presInd 之前，保障 presInd 最后写入使 indMap(sum) 现有 by['1sg']==='sum' 不破；缺 passiveParticipleStem 静默跳过
  if (p.passiveParticipleStem) {
    const stem = p.passiveParticipleStem
    // 分词单词（3 性别 × 2 数，主格）：sg 外层、gender 内层(m→f→n)，保障阴性单数先于中性复数入索引
    for (const num of PARTICIPLE_NUMBERS) {
      for (const g of IRREG_GENDERS) {
        forms.push({
          citation: p.citation,
          lemma: p.lemma,
          mood: 'ptc',
          voice: 'pass',
          tense: 'perf',
          gender: g,
          person: '3sg',
          number: num,
          form: (stem + PPP_NOM[g][num]).toLowerCase(),
          features: `${LATIN_IRREGULAR_GENDER_LABELS[g]}·${num === 'sg' ? '单数' : '复数'}·完成时被动分词`,
        })
      }
    }
    // 分词 + sum 三时态分析形式（perf/plup/futperf × 6 人称 × 3 性别）
    for (const tense of ['perf', 'plup', 'futperf'] as const) {
      const aux = SUM_AUX_FORMS[PASSIVE_PERFECT_AUX[tense]]
      for (let i = 0; i < 6; i++) {
        const person = PERSONS[i]
        const num = NUMBERS[i]
        for (const g of IRREG_GENDERS) {
          const participle = stem + PPP_NOM[g][num]
          forms.push({
            citation: p.citation,
            lemma: p.lemma,
            mood: 'ind',
            voice: 'pass',
            tense,
            gender: g,
            person,
            number: num,
            form: `${participle} ${aux[i]}`.toLowerCase(),
            features: `${LATIN_PERSON_LABELS[person]}·${PASSIVE_PERFECT_TENSE_LABELS[tense]}·被动态·直陈式·${LATIN_IRREGULAR_GENDER_LABELS[g]}`,
          })
        }
      }
    }
    // 被动态·完成时系统·虚拟式（切片3i）：分词 + sum 虚拟式助动词（对称切片7b/3e 分词+sum 直陈 + 切片3f/3g 的 sum 虚拟式）
    // 完成时被动虚拟式 = 分词 + sum 现在虚拟式（sim/sīs/sit…）；过去完成时被动虚拟式 = 分词 + sum 未完成虚拟式（essem/essēs…）。
    // 仅 eō/ferō 有被动分词（切片3e 口径）；复用 sum 种子 presSub/impSub 作助动词，机械派生，无同形冲突（ītus sim ≠ ītus sum 直陈）。
    const sumSubjPres = LATIN_IRREGULAR_VERB_SEED[0].presSub!
    const sumSubjImp = LATIN_IRREGULAR_VERB_SEED[0].impSub!
    const SUBJ_PERF_PASSIVE_AUX: Array<['perf' | 'plup', string[]]> = [['perf', sumSubjPres], ['plup', sumSubjImp]]
    for (const [subTense, aux] of SUBJ_PERF_PASSIVE_AUX) {
      for (let i = 0; i < 6; i++) {
        const person = PERSONS[i]
        const num = NUMBERS[i]
        for (const g of IRREG_GENDERS) {
          const participle = stem + PPP_NOM[g][num]
          forms.push({
            citation: p.citation,
            lemma: p.lemma,
            mood: 'sub',
            voice: 'pass',
            tense: subTense,
            gender: g,
            person,
            number: num,
            form: `${participle} ${aux[i]}`.toLowerCase(),
            features: `${LATIN_PERSON_LABELS[person]}·${subTense === 'perf' ? '完成时' : '过去完成时'}·被动态·虚拟式·${LATIN_IRREGULAR_GENDER_LABELS[g]}`,
          })
        }
      }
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
  // 现在虚拟式（切片3f）：mood='sub' tense='pres' 6 人称；置于 presInd 之后、futInd 之后，
  // 保障 feram 同形边界（将来时 1sg 直陈优先入索引，虚拟式 feram 经 buildIrrIndex if(!idx.has) 跳过，仅生成层存在）
  if (p.presSub) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'sub',
        tense: 'pres',
        person,
        number: NUMBERS[i],
        form: p.presSub[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·现在时·虚拟式`,
      })
    }
  }
  // 未完成虚拟式（切片3g）：mood='sub' tense='imp' 6 人称；对称切片8b；置于 presSub 之后（虚拟式主轴聚合）。
  // 7 动词范式无同形冲突，索引无需优先级处理。
  if (p.impSub) {
    for (let i = 0; i < 6; i++) {
      const person = PERSONS[i]
      forms.push({
        citation: p.citation,
        lemma: p.lemma,
        mood: 'sub',
        tense: 'imp',
        person,
        number: NUMBERS[i],
        form: p.impSub[i].toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·未完成时·虚拟式`,
      })
    }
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
          gender: f.gender,
          voice: f.voice,
          tense: f.tense,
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
