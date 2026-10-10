// ============================================================
// 古典语引 · 词法形态引擎（拉丁语动词，规则动词）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次①切片2，建于切片1（名词五变格）之上。
// 纯函数 + 数据驱动词尾表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 切片2 范围：现在时·主动态·直陈式（praesens·actīvum·indicātīvus），4 变位法 + 第三变位法 -iō 变体，规则动词。
// 切片4 范围：在切片2 之上增补未完成时·主动态·直陈式（imperfectum，全规则派生），4 变位法 + 第三变位法 -iō 变体。
// 切片5 范围：在切片2/4 之上增补「完成时系统」·主动态·直陈式——完成时(perfect)/过去完成时(pluperfect)/将来完成时(future perfect)，
//   4 变位法 + 第三变位法 -iō 变体。完成时词干无法从_present 词干可靠派生，按动词存储 perfectStem（第三主要部分去尾 -ī）。
// 切片6 范围：在切片2/4/5 之上增补「将来时主动态·直陈式」(futūrum·actīvum·indicātīvus)，把主动直陈六时态(pres/imp/fut/perf/plup/futperf)做满。
//   1st/2nd 变位法：裸词干 + 主题元音(ā/ē) + b + 人称词尾；3rd/4th（+3rd -iō）：裸词干 + a/e 主题 + 现在式人称词尾。
// 切片7 范围：在切片2/4/6 之上增补「被动态·直陈式 合成三时态」(passīvum·indicātīvus：praes/imperfectum/futūrum)，把主动三合成时态做被动对照(act→pass)。
//   被动人称词尾 -r/-ris/-tur/-mur/-minī/-ntur 替换主动词尾；与切片2/4/6 同源派生（共用裸词干+主题元音）。
// 切片8 范围：在切片2 之上增补「现在虚拟式/现在命令式/现在不定式」(praesēns coniūnctīvus/imperātīvus/īnfinītīvus)，补语气维度(mood)。
//   现在虚拟式 6 人称：1st 用 e 主题（amem）、2nd 用 ea 主题（moneam）、3rd 用 a 主题（regam）、4th 与 3rd -iō 用 ia 主题（audiam/capiam）；现在命令式仅 2sg/2pl；现在不定式=lemma 本身。
//   切片8b 已做 未完成虚拟式(impf subj, 现在词干 + rē(1/2) / erē(3/4/io) 标记 + 主动人称词尾, 主动 6 人称, mood=sub/tense=imp)；与现在虚拟式(切片8)共用同套人称词尾, 差异在主题(现在虚拟式用 e/ea/a/ia, 未完成虚拟式用 rē/erē)。
// 切片7b 范围：在切片5（完成时系统）/切片7（被动态·合成三时态）之上增补「被动态·完成时系统 分析形式」
//   (passīvum：perfectum / plūsquamperfectum / futūrum perfectum)，拉丁语此处为「分析形式」而非合成词尾。
//   形成 = 完成时被动分词（第四主要部分，主格，随主语性数变）+ 助动词 sum 的相应时态；
//   引入性别范畴(gender)与第四主要部分(passiveParticipleStem)，并新增 mood='ptc'（分词）。
//   分词 + sum 的两词短语形态（amātus sum）与既有单词 token 模型不同；同时把分词单词单独挂入反向索引，
//   以便 ReaderWordPopup 查词弹层/磨耳朵按「词」消费。
//   （sum·esse / posse / ferre / īre / velle·nōlle·mālle / eō）/ 古希腊·梵语动词 / 与三维 FSRS / 磨耳朵联动。
// ============================================================

import { SUM_AUX_FORMS, type LatinAuxTense } from './morphology-irregular'

export type LatinVerbConjugation = 1 | 2 | 3 | 4
export type LatinPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'
export type LatinNumber = 'sg' | 'pl'
export type LatinTense = 'pres' | 'imp' | 'perf' | 'plup' | 'futperf' | 'fut'
export type LatinVoice = 'act' | 'pass'
export type LatinMood = 'ind' | 'sub' | 'imp' | 'inf' | 'ptc'
export type LatinGender = 'm' | 'f' | 'n'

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
  /** 性别范畴：仅「完成时被动分词」及其参与的合成形态有值（主格，随主语性数变）；缺省表示不涉及性范畴（切片1-8b 全部形态）。 */
  gender?: LatinGender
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
  gender?: LatinGender
}

/** 词条（生成用；lemma 为现在不定式，如 amāre） */
export interface LatinVerbEntry {
  lemma: string
  conjugation: LatinVerbConjugation
  /** 第三变位法 -iō 变体（如 capere），词尾同 -iō 而非标准第三变位法 */
  io?: boolean
  /** 完成时词干（第三主要部分去尾 -ī），如 amāre→amāv-；无法从_present 词干可靠派生，须按动词存储。缺省则该动词不参与完成时系统生成。 */
  perfectStem?: string
  /** 完成时被动分词词干（第四主要部分去尾 -us），如 amātum→amāt- / monitum→monit- / rēctum→rēct-；
   *  无法可靠派生，须按动词存储。缺省则该动词不参与被动态完成时系统生成（静默跳过）。 */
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

// ---- 完成时系统（perfect / pluperfect / future perfect）主动态·直陈式 词尾 ----
// 完成时词干（perfectStem）无法从_present 词干可靠派生，须按动词显式存储（第三主要部分去尾 -ī）。
// 词尾长短音依权威范式（elōn.io / orbilat / Wiktionary 古典拉丁）：
//   完成时主动直陈：-ī/-istī/-it/-imus/-istis/-ērunt
//   过去完成时：-eram/-erās/-erat/-erāmus/-erātis/-erant
//   将来完成时：-erō/-eris/-erit/-erimus/-eritis/-erint
const PERF_ENDINGS: EndingRow = ['ī', 'istī', 'it', 'imus', 'istis', 'ērunt']
const PLUP_ENDINGS: EndingRow = ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant']
const FUTPERF_ENDINGS: EndingRow = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint']

/**
 * 把完成时系统某一时态的 6 人称形态推入 forms（纯函数、零副作用、零网络）。
 * 缺 perfectStem 时静默跳过（该词条不参与完成时系统，不崩）。
 */
function pushPerfectForms(
  forms: LatinVerbForm[],
  entry: LatinVerbEntry,
  endings: EndingRow,
  tense: LatinTense,
  tenseLabel: string,
): void {
  const stem = entry.perfectStem
  if (!stem) return
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense,
      voice: 'act',
      mood: 'ind',
      form: (stem + endings[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·${tenseLabel}·主动态·直陈式`,
    })
  }
}

export function generateLatinVerbPerfect(entry: LatinVerbEntry): LatinVerbForm[] {
  const forms: LatinVerbForm[] = []
  pushPerfectForms(forms, entry, PERF_ENDINGS, 'perf', '完成时')
  return forms
}

export function generateLatinVerbPluperfect(entry: LatinVerbEntry): LatinVerbForm[] {
  const forms: LatinVerbForm[] = []
  pushPerfectForms(forms, entry, PLUP_ENDINGS, 'plup', '过去完成时')
  return forms
}

export function generateLatinVerbFuturePerfect(entry: LatinVerbEntry): LatinVerbForm[] {
  const forms: LatinVerbForm[] = []
  pushPerfectForms(forms, entry, FUTPERF_ENDINGS, 'futperf', '将来完成时')
  return forms
}

// ---- 将来时主动态·直陈式（futūrum·actīvum·indicātīvus）----
// 1st/2nd 变位法：裸词干 + 主题元音(ā/ē) + b + 人称词尾（-bō/-bis/-bit/-bimus/-bitis/-bunt）。
// 3rd/4th 变位法（+ 3rd -iō）：裸词干 + a/e 主题 + 现在式人称词尾（-am/-ēs/-et/-ēmus/-ētis/-ent）；3rd -iō 插 i（capiam）。
// 词尾长短音依权威范式（Wiktionary / orbilat 古典拉丁）：amābō·amābis·amābit·amābimus·amābitis·amābunt /
//   regam·regēs·reget·regēmus·regētis·regent / capiam·capiēs·capiet·capiēmus·capiētis·capient。
const FUT_ACT_12_ENDINGS: { 1: EndingRow; 2: EndingRow } = {
  1: ['ābō', 'ābis', 'ābit', 'ābimus', 'ābitis', 'ābunt'],
  2: ['ēbō', 'ēbis', 'ēbit', 'ēbimus', 'ēbitis', 'ēbunt'],
}
const FUT_ACT_34_ENDINGS: EndingRow = ['am', 'ēs', 'et', 'ēmus', 'ētis', 'ent']
const FUT_ACT_34_IO_ENDINGS: EndingRow = ['iam', 'iēs', 'iet', 'iēmus', 'iētis', 'ient']

export function generateLatinVerbFuture(entry: LatinVerbEntry): LatinVerbForm[] {
  const stem = bareStem(entry.lemma, entry.conjugation)
  // 1st/2nd：-b- 系（含主题元音 ā/ē）；3rd 非 -iō：a/e 主题无 i；3rd -iō 与 4th：插 i（capiam/audiam）。
  const endings =
    entry.conjugation === 1
      ? FUT_ACT_12_ENDINGS[1]
      : entry.conjugation === 2
        ? FUT_ACT_12_ENDINGS[2]
        : entry.conjugation === 3 && !entry.io
          ? FUT_ACT_34_ENDINGS
          : FUT_ACT_34_IO_ENDINGS
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense: 'fut',
      voice: 'act',
      mood: 'ind',
      form: (stem + endings[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·将来时·主动态·直陈式`,
    })
  }
  return forms
}

// ---- 被动态·直陈式 合成三时态（passīvum·indicātīvus：praesēns/imperfectum/futūrum）----
// 被动人称词尾 -r/-ris/-tur/-mur/-minī/-ntur 替换主动词尾；与切片2/4/6 共用裸词干+主题元音。
// 词尾长短音依权威范式（Wiktionary / orbilat 古典拉丁）：amor·amāris·amātur·amāmur·amāminī·amantur /
//   amābar·amābāris·amābātur·amābāmur·amābāminī·amābantur / amābor·amāberis·amābitur·amābimur·amābiminī·amābuntur。
// 3rd -iō 与 4th 将来时/未完成时同形插 i（capior/audiēbar）；现在时 3rd -iō 在 2sg/2pl 无 i（caperis/capiminī），与 4th 有别。
type PassCat = 'c1' | 'c2' | 'c3' | 'c4' | 'c3io'
function passCat(entry: LatinVerbEntry): PassCat {
  if (entry.conjugation === 1) return 'c1'
  if (entry.conjugation === 2) return 'c2'
  if (entry.conjugation === 4) return 'c4'
  return entry.io ? 'c3io' : 'c3'
}

const PASS_PRES_ENDINGS: Record<PassCat, EndingRow> = {
  c1: ['or', 'āris', 'ātur', 'āmur', 'āminī', 'antur'],
  c2: ['eor', 'ēris', 'ētur', 'ēmur', 'ēminī', 'entur'],
  c3: ['or', 'eris', 'itur', 'imur', 'iminī', 'untur'],
  c4: ['ior', 'īris', 'ītur', 'īmur', 'īminī', 'iuntur'],
  c3io: ['ior', 'eris', 'itur', 'imur', 'iminī', 'iuntur'],
}
const PASS_IMP_ENDINGS: Record<PassCat, EndingRow> = {
  c1: ['ābar', 'ābāris', 'ābātur', 'ābāmur', 'ābāminī', 'ābantur'],
  c2: ['ēbar', 'ēbāris', 'ēbātur', 'ēbāmur', 'ēbāminī', 'ēbantur'],
  c3: ['ēbar', 'ēbāris', 'ēbātur', 'ēbāmur', 'ēbāminī', 'ēbantur'],
  c4: ['iēbar', 'iēbāris', 'iēbātur', 'iēbāmur', 'iēbāminī', 'iēbantur'],
  c3io: ['iēbar', 'iēbāris', 'iēbātur', 'iēbāmur', 'iēbāminī', 'iēbantur'],
}
const PASS_FUT_ENDINGS: Record<PassCat, EndingRow> = {
  c1: ['ābor', 'āberis', 'ābitur', 'ābimur', 'ābiminī', 'ābuntur'],
  c2: ['ēbor', 'ēberis', 'ēbitur', 'ēbimur', 'ēbiminī', 'ēbuntur'],
  c3: ['ar', 'ēris', 'ētur', 'ēmur', 'ēminī', 'entur'],
  c4: ['iar', 'iēris', 'iētur', 'iēmur', 'iēminī', 'ientur'],
  c3io: ['iar', 'iēris', 'iētur', 'iēmur', 'iēminī', 'ientur'],
}

function buildPassiveForms(
  entry: LatinVerbEntry,
  endings: Record<PassCat, EndingRow>,
  tense: LatinTense,
  tenseLabel: string,
): LatinVerbForm[] {
  const stem = bareStem(entry.lemma, entry.conjugation)
  const e = endings[passCat(entry)]
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense,
      voice: 'pass',
      mood: 'ind',
      form: (stem + e[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·${tenseLabel}·被动态·直陈式`,
    })
  }
  return forms
}

export function generateLatinVerbPassivePresent(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassiveForms(entry, PASS_PRES_ENDINGS, 'pres', '现在时')
}
export function generateLatinVerbPassiveImperfect(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassiveForms(entry, PASS_IMP_ENDINGS, 'imp', '未完成时')
}
export function generateLatinVerbPassiveFuture(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassiveForms(entry, PASS_FUT_ENDINGS, 'fut', '将来时')
}

// ---- 现在虚拟式 / 现在命令式 / 现在不定式（praesēns coniūnctīvus / imperātīvus / īnfinītīvus）----
// 现在虚拟式：1st 用 e 主题（amem）、2nd 用 ea 主题（moneam）、3rd 用 a 主题（regam）、4th 与 3rd -iō 用 ia 主题（audiam/capiam）。
// 词尾长短音依权威范式（Wiktionary / orbilat 古典拉丁）：amem·amēs·amet·amēmus·amētis·ament /
//   regam·regās·regat·regāmus·regātis·regant / audiam·audiās·audiat·audiāmus·audiātis·audiant。
// 注：3rd/4th/3rd-io 现在虚拟式 1sg 与将来时主动 1sg 同形（regam/audiam/capiam），拉丁固有歧义，反向索引取先入者。
const SUBJ_ENDINGS: Record<'c1' | 'c2' | 'c3' | 'c4io', EndingRow> = {
  c1: ['em', 'ēs', 'et', 'ēmus', 'ētis', 'ent'],
  c2: ['eam', 'eās', 'eat', 'eāmus', 'eātis', 'eant'],
  c3: ['am', 'ās', 'at', 'āmus', 'ātis', 'ant'],
  c4io: ['iam', 'iās', 'iat', 'iāmus', 'iātis', 'iant'],
}
function subjCat(entry: LatinVerbEntry): 'c1' | 'c2' | 'c3' | 'c4io' {
  if (entry.conjugation === 1) return 'c1'
  if (entry.conjugation === 2) return 'c2'
  if (entry.conjugation === 3 && entry.io) return 'c4io'
  if (entry.conjugation === 4) return 'c4io'
  return 'c3'
}

// 现在命令式（仅 2sg/2pl）：1st ā/āte、2nd ē/ēte、3rd e/ite、4th ī/īte（3rd -iō 与 3rd 同形）。
const IMPERATIVE_ENDINGS: Record<LatinVerbConjugation, [string, string]> = {
  1: ['ā', 'āte'],
  2: ['ē', 'ēte'],
  3: ['e', 'ite'],
  4: ['ī', 'īte'],
}
const IMP_PERSONS: LatinPerson[] = ['2sg', '2pl']
const IMP_NUMBERS: LatinNumber[] = ['sg', 'pl']

export function generateLatinVerbSubjunctivePresent(entry: LatinVerbEntry): LatinVerbForm[] {
  const stem = bareStem(entry.lemma, entry.conjugation)
  const e = SUBJ_ENDINGS[subjCat(entry)]
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense: 'pres',
      voice: 'act',
      mood: 'sub',
      form: (stem + e[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·现在时·主动态·虚拟式`,
    })
  }
  return forms
}

export function generateLatinVerbImperativePresent(entry: LatinVerbEntry): LatinVerbForm[] {
  const stem = bareStem(entry.lemma, entry.conjugation)
  const e = IMPERATIVE_ENDINGS[entry.conjugation]
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 2; i++) {
    const person = IMP_PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: IMP_NUMBERS[i],
      tense: 'pres',
      voice: 'act',
      mood: 'imp',
      form: (stem + e[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·现在时·主动态·命令式`,
    })
  }
  return forms
}

// 现在不定式 = lemma 本身（规则动词不定式即词典形）；person 用 3sg 哨兵（无真实人称），以 mood='inf' 标注。
export function generateLatinVerbInfinitivePresent(entry: LatinVerbEntry): LatinVerbForm[] {
  return [{
    lemma: entry.lemma,
    conjugation: entry.conjugation,
    io: !!entry.io,
    person: '3sg',
    number: 'sg',
    tense: 'pres',
    voice: 'act',
    mood: 'inf',
    form: entry.lemma.toLowerCase(),
    features: '现在时·主动态·不定式',
  }]
}

// ---- 未完成虚拟式（imperfect subjunctive，impf subj，主动态）----
// 形成：现在词干 + rē(1st/2nd/4th) 或 erē(3rd/3rd-io) + 主动人称词尾(-m/-s/-t/-mus/-tis/-nt)；4th 与 1st/2nd 同用 rē（词干已含 ī 主题元音）。
// 与现在虚拟式(切片8)同套人称词尾，差异在主题：现在虚拟式用 e/ea/a/ia，未完成虚拟式用 rē/erē 标记。
// 词尾长短音依权威范式（Wiktionary / orbilat 古典拉丁）：amārem·amārēs·amārēt·amārēmus·amārētis·amārent /
//   regerem·regerēs·regeret·regerēmus·regerētis·regerent / audīrem·audīrēs·audīret·audīrēmus·audīrētis·audīrent。
// 注：3rd -iō 未完成虚拟式与 3rd 同形（caperem，不用 ia 主题），区别于现在虚拟式的 capiam。
// 现在词干（带主题元音），用于未完成虚拟式等须保留主题元音的形态：
//   1st/2nd/4th 主题元音 ā/ē/ī 属词干，仅去尾 -re → amāre→amā / monēre→monē / audīre→audī；
//   3rd/3rd-io 主题元音 e 属词尾 -ere，须去尾 -ere → regere→reg / capere→cap。
// 与 bareStem（去整段词尾 -āre/-ēre/-ere/-īre，得 am/mon/reg/cap/aud）不同；未完成虚拟式须带主题元音。
function presentStem(lemma: string, conjugation: LatinVerbConjugation): string {
  const low = lemma.toLowerCase()
  if (conjugation === 3) {
    if (low.endsWith('ere')) return low.slice(0, low.length - 3)
    return low
  }
  if (low.endsWith('re')) return low.slice(0, low.length - 2)
  return low
}
const SUBJ_IMP_12_ENDINGS: EndingRow = ['rem', 'rēs', 'ret', 'rēmus', 'rētis', 'rent']
const SUBJ_IMP_34_ENDINGS: EndingRow = ['erem', 'erēs', 'eret', 'erēmus', 'erētis', 'erent']
function subjImpCat(entry: LatinVerbEntry): 'c12' | 'c34' {
  // 1st/2nd/4th 用 rē 主题（词干已含主题元音 ā/ē/ī）；3rd/3rd-io 用 erē（词干无主题元音）。
  if (entry.conjugation === 3) return 'c34'
  return 'c12'
}

export function generateLatinVerbSubjunctiveImperfect(entry: LatinVerbEntry): LatinVerbForm[] {
  const stem = presentStem(entry.lemma, entry.conjugation)
  const e = subjImpCat(entry) === 'c12' ? SUBJ_IMP_12_ENDINGS : SUBJ_IMP_34_ENDINGS
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    forms.push({
      lemma: entry.lemma,
      conjugation: entry.conjugation,
      io: !!entry.io,
      person,
      number: NUMBERS[i],
      tense: 'imp',
      voice: 'act',
      mood: 'sub',
      form: (stem + e[i]).toLowerCase(),
      features: `${LATIN_PERSON_LABELS[person]}·未完成时·主动态·虚拟式`,
    })
  }
  return forms
}


// ---- 完成时被动分词（第四主要部分）与被动态·完成时系统 分析形式（切片7b）----
// 拉丁语被动态完成时系统为「分析形式」= 完成时被动分词（第四主要部分，主格，随主语性数变）+ 助动词 sum 的相应时态：
//   完成时(perf)      = 分词 + sum 现在时      → amātus sum / amāta es / amātum est ...
//   过去完成时(plup)   = 分词 + sum 未完成时     → amātus eram / amāta erās ...
//   将来完成时(futperf) = 分词 + sum 将来时      → amātus erō / amāta eris ...
// 分词主格词尾（性别 × 数）：阳性 sg -us / pl -ī；阴性 sg -a / pl -ae；中性 sg -um / pl -a。
export const LATIN_GENDER_LABELS: Record<LatinGender, string> = {
  m: '阳性',
  f: '阴性',
  n: '中性',
}
const PPP_NOM: Record<LatinGender, Record<LatinNumber, string>> = {
  m: { sg: 'us', pl: 'ī' },
  f: { sg: 'a', pl: 'ae' },
  n: { sg: 'um', pl: 'a' },
}
const GENDERS: LatinGender[] = ['m', 'f', 'n']
const PARTICIPLE_NUMBERS: LatinNumber[] = ['sg', 'pl']
/** 被动态完成时三时态 → 所搭配的助动词 sum 时态 */
const PASSIVE_PERFECT_AUX: Record<'perf' | 'plup' | 'futperf', LatinAuxTense> = {
  perf: 'pres',
  plup: 'imp',
  futperf: 'fut',
}
const PASSIVE_PERFECT_TENSE_LABELS: Record<'perf' | 'plup' | 'futperf', string> = {
  perf: '完成时',
  plup: '过去完成时',
  futperf: '将来完成时',
}

/**
 * 完成时被动分词单词形态（6 形：3 性别 × 2 数，主格）。
 * mood='ptc'；person 用 3sg 哨兵（分词无人称），number 随分词数；专供反向还原按「单词」消费（查词弹层）。
 * 拉丁固有歧义：阴性单数与中性复数同形（amāta）——遍历按 number 外层(sg→pl)、gender 内层(m→f→n)，
 *   故阴性单数先入索引，反向还原解析为阴性单数；已用文档+测试规避（不可指望单查得中性复数）。
 */
export function generateLatinVerbPerfectPassiveParticiple(entry: LatinVerbEntry): LatinVerbForm[] {
  const stem = entry.passiveParticipleStem
  if (!stem) return []
  const forms: LatinVerbForm[] = []
  for (const num of PARTICIPLE_NUMBERS) {
    for (const g of GENDERS) {
      forms.push({
        lemma: entry.lemma,
        conjugation: entry.conjugation,
        io: !!entry.io,
        person: '3sg',
        number: num,
        tense: 'perf',
        voice: 'pass',
        mood: 'ptc',
        gender: g,
        form: (stem + PPP_NOM[g][num]).toLowerCase(),
        features: `${LATIN_GENDER_LABELS[g]}·${num === 'sg' ? '单数' : '复数'}·完成时被动分词`,
      })
    }
  }
  return forms
}

/** 被动态·完成时系统 分析形式合成（内部复用）：分词（随人称对应数 + 性别）+ sum 助动词 */
function buildPassivePerfectAnalytic(
  entry: LatinVerbEntry,
  tense: 'perf' | 'plup' | 'futperf',
): LatinVerbForm[] {
  const stem = entry.passiveParticipleStem
  if (!stem) return []
  const aux = SUM_AUX_FORMS[PASSIVE_PERFECT_AUX[tense]]
  const forms: LatinVerbForm[] = []
  for (let i = 0; i < 6; i++) {
    const person = PERSONS[i]
    const num = NUMBERS[i]
    for (const g of GENDERS) {
      const participle = stem + PPP_NOM[g][num]
      forms.push({
        lemma: entry.lemma,
        conjugation: entry.conjugation,
        io: !!entry.io,
        person,
        number: num,
        tense,
        voice: 'pass',
        mood: 'ind',
        gender: g,
        form: `${participle} ${aux[i]}`.toLowerCase(),
        features: `${LATIN_PERSON_LABELS[person]}·${PASSIVE_PERFECT_TENSE_LABELS[tense]}·被动态·直陈式·${LATIN_GENDER_LABELS[g]}`,
      })
    }
  }
  return forms
}

/** 被动态·完成时 直陈式（perfectum passīvum）：分词 + sum 现在时 → amātus sum */
export function generateLatinVerbPassivePerfect(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassivePerfectAnalytic(entry, 'perf')
}

/** 被动态·过去完成时 直陈式（plūsquamperfectum passīvum）：分词 + sum 未完成时 → amātus eram */
export function generateLatinVerbPassivePluperfect(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassivePerfectAnalytic(entry, 'plup')
}

/** 被动态·将来完成时 直陈式（futūrum perfectum passīvum）：分词 + sum 将来时 → amātus erō */
export function generateLatinVerbPassiveFuturePerfect(entry: LatinVerbEntry): LatinVerbForm[] {
  return buildPassivePerfectAnalytic(entry, 'futperf')
}

// ---- 内置种子词库（拉丁语常用规则动词，覆盖 4 变位法 + 第三变位法 -iō 变体；后续波次扩数据） ----
// perfectStem 取第三主要部分去尾 -ī（amāre→amāv- / monēre→monu- / regere→rēx- / capere→cēp- / audīre→audīv-）。
// passiveParticipleStem 取第四主要部分（完成时被动分词）去尾 -us（amātum→amāt- / monitum→monit- / rēctum→rēct- / captum→capt- / audītum→audīt-）。
export const LATIN_VERB_SEED_LEXICON: LatinVerbEntry[] = [
  { lemma: 'amāre', conjugation: 1, perfectStem: 'amāv', passiveParticipleStem: 'amāt' }, // 爱
  { lemma: 'monēre', conjugation: 2, perfectStem: 'monu', passiveParticipleStem: 'monit' }, // 警告
  { lemma: 'regere', conjugation: 3, perfectStem: 'rēx', passiveParticipleStem: 'rēct' }, // 统治
  { lemma: 'capere', conjugation: 3, io: true, perfectStem: 'cēp', passiveParticipleStem: 'capt' }, // 取
  { lemma: 'audīre', conjugation: 4, perfectStem: 'audīv', passiveParticipleStem: 'audīt' }, // 听
]

let verbIndex: Map<string, LatinVerbAnalysis> | null = null

function buildVerbIndex(): Map<string, LatinVerbAnalysis> {
  const idx = new Map<string, LatinVerbAnalysis>()
  for (const entry of LATIN_VERB_SEED_LEXICON) {
    for (const f of [
      ...generateLatinVerb(entry),
      ...generateLatinVerbImperfect(entry),
      ...generateLatinVerbPerfect(entry),
      ...generateLatinVerbPluperfect(entry),
      ...generateLatinVerbFuturePerfect(entry),
      ...generateLatinVerbFuture(entry),
      ...generateLatinVerbPassivePresent(entry),
      ...generateLatinVerbPassiveImperfect(entry),
      ...generateLatinVerbPassiveFuture(entry),
      ...generateLatinVerbSubjunctivePresent(entry),
      ...generateLatinVerbSubjunctiveImperfect(entry),
      ...generateLatinVerbImperativePresent(entry),
      ...generateLatinVerbInfinitivePresent(entry),
      ...generateLatinVerbPerfectPassiveParticiple(entry),
      ...generateLatinVerbPassivePerfect(entry),
      ...generateLatinVerbPassivePluperfect(entry),
      ...generateLatinVerbPassiveFuturePerfect(entry),
    ]) {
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
        gender: f.gender,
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
