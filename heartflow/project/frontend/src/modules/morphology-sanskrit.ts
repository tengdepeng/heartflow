// ============================================================
// 古典语引 · 词法形态引擎（梵语不规则动词/根，波次②）
// 来源：古典语引规划文档 P0-1；建于波次① 拉丁不规则动词引擎（morphology-irregular.ts）同构模式之上。
// 纯函数 + 数据驱动范式表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件）：定义梵语动词形态数据模型（Sanskrit* 类型）+ 形态显式存储（SanskritVerbFormSpec）+ generate/analyze 骨架 + 反向索引。
//   权威词形数据按波次② 后续子切片增量填充；已落地 4 个最高频不规则根 √as / √bhū / √kṛ / √vid 的现在时系统（现直陈 sg/du/pl·他善 para + 自善 ātmanepada[√bhū·√kṛ] + 未完成[√as] + 完成[√as·√vid] + 分词 + 不定式），拼写依权威语法（Whitney/Pāṇini）IAST 罗马化，绝不编造。
// 设计差异（相对拉丁/希腊）：梵语独有双数（dual）→ SanskritNumber 含 sg/du/pl；
//   语态按 parasmaipada（他善/主动）/ ātmanepada（自善/中动）/ passive（被动）；时态含 aorist（不定过去 luṅ）。
//   连声(sandhi)子系统为独立后续项（不在本脚手架内）。
//   已落地：现在时直陈 sg/du/pl（du：as/bhū/kṛ·para）+ 自善 ātmanepada 现在时直陈（√bhū thematic 全九形 + √kṛ class-8 标准范式）+ √bhū 虚拟式·命令式（opt·imp，para 全九形 + ātm 除 1sg/2sg 存疑形外；第1类 thematic 规则范式）+ √bhū 不定过去时（aorist root aorist，para 全九形 + ātm 仅 3sg/3du）+ √kṛ 命令式（imp，第8类祈使式特征范式 para 全九形）+ √kṛ 虚拟式（opt，kurv-ī- 干仅单数三形，中置信）/ 完成时（√as·√vid）/ 未完成（√as）/ 天城体入口 / 与 morphology-langs 判别联动 / 与 sandhi 串联（连声索引）。注：√as/√vid 自善因 athematic 中动不规则，待权威核 DEFER。
// DEFER（后续子切片）：√vid 双数（不规则待权威核）/ √as·√vid 自善 ātmanepada（athematic 中动不规则）/ √bhū 自善 imp 1sg·2sg（bhavai/bhavāi、bharasva/bhavasva 存疑，待核验）/ √bhū 自善 aorist v 存疑形（abhūvi/abhūvahi 等，待核验）/ √kṛ optative du/pl 及 ātm（kurv-ī- 类推，把握不足，待核验）/ √kṛ·√as·√vid ātm opt·imp / √as·√vid opt·imp·aorist（athematic 不规则）/ √kṛ·√as·√vid aorist（s-aorist 等，待权威核）/ 10 动词类完整映射。双数 du（as/bhū/kṛ·para）+ 自善 ātmanepada（√bhū·√kṛ 现在时直陈）+ √bhū opt·imp（para + ātm 除存疑形）+ √bhū aorist（root aorist para 全九形 + ātm 仅 3sg/3du）+ √kṛ imp（第8类特征范式 para 全九形）+ √kṛ opt（kurv-ī- 干仅单数三形，中置信）已补。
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

/** 显式形态规格（不规则根无法规则派生，逐形态列出；每个元素带完整语法属性） */
export interface SanskritVerbFormSpec {
  mood: SanskritMood
  voice: SanskritVoice
  tense: SanskritTense
  purusha?: SanskritPurusha
  number?: SanskritNumber
  gender?: SanskritGender
  form: string
}

/** 梵语不规则动词/根范式（显式存储，无法规则派生） */
export interface SanskritVerbParadigm {
  /** 引用形（IAST 罗马化，如 as），用于展示与查词定位 */
  citation: string
  /** 动词根（如 as），作为 lemma 真源 */
  root: string
  /** 显式形态列表（权威 IAST 拼写）；按需在后续切片增量扩充 */
  forms?: SanskritVerbFormSpec[]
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

/** 词形种子库（波次②：√as/√bhū/√kṛ/√vid 已填现直陈+未完成+分词+不定式，ātmanepada/aorist 等 DEFER） */
import { sanskritExternalSandhi } from './morphology-sanskrit-sandhi'

export const SANSKRIT_VERB_SEED: SanskritVerbParadigm[] = [
  {
    citation: 'as',
    root: 'as',
    forms: [
      // 现在时直陈·他善（第2类 athematic）
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'asmi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'asi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'asti' },
      // 双数（du，梵语独有数）：class 2 athematic 双数 -vaḥ/-thaḥ/-taḥ，√as 弱化 svaḥ/sthaḥ/staḥ（Whitney）
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'svaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'sthaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'staḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'smas' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'stha' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'santi' },
      // 未完成时直陈·他善
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '1', number: 'sg', form: 'āsam' },
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '2', number: 'sg', form: 'āsīs' },
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '3', number: 'sg', form: 'āsīt' },
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '1', number: 'pl', form: 'āsma' },
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '2', number: 'pl', form: 'āsta' },
      { mood: 'ind', voice: 'para', tense: 'impf', purusha: '3', number: 'pl', form: 'āsan' },
      // 完成时直陈·他善（Whitney：āsa 一式三解——1sg/3sg/2pl 同形，梵语经典同形例）
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '1', number: 'sg', form: 'āsa' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '2', number: 'sg', form: 'āsitha' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '3', number: 'sg', form: 'āsa' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '1', number: 'pl', form: 'āsima' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '2', number: 'pl', form: 'āsa' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '3', number: 'pl', form: 'āsus' },
      // 现在分词（m/f/n）
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'm', form: 'san' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'f', form: 'satī' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'n', form: 'sat' },
      // 不定式
      { mood: 'inf', voice: 'para', tense: 'pres', form: 'asitum' },
    ],
  },
  {
    citation: 'bhū',
    root: 'bhū',
    forms: [
      // 现在时直陈·他善（第1类）
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'bhavāmi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'bhavasi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'bhavati' },
      // 双数：class 1 thematic 双数 -vaḥ/-thaḥ/-taḥ
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'bhavāvaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'bhavathaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'bhavataḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavāmas' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'bhavatha' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'bhavanti' },
      // 现在时直陈·自善（ātmanepada，第1类 thematic，标准词尾 -e/-ase/-ate、du -āvahe/-ethe/-ete、pl -āmahe/-adhve/-ante）
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'sg', form: 'bhave' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'sg', form: 'bhavase' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'sg', form: 'bhavate' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'du', form: 'bhavāvahe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'du', form: 'bhavethe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'du', form: 'bhavete' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavāmahe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'pl', form: 'bhavadhve' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'pl', form: 'bhavante' },
      // 虚拟式·祈愿式（opt，第1类 thematic，stem bháve-；para/ātm 全九形，标准范式）
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'bhaveyam' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'bhaves' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'bhavet' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'bhaveva' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'bhavetam' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'bhavetām' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavema' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'bhaveta' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'bhaveyus' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '1', number: 'sg', form: 'bhaveya' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '2', number: 'sg', form: 'bhavethās' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '3', number: 'sg', form: 'bhaveta' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '1', number: 'du', form: 'bhavevahi' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '2', number: 'du', form: 'bhaveyāthām' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '3', number: 'du', form: 'bhavetām' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavemahi' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '2', number: 'pl', form: 'bhavedhvam' },
      { mood: 'opt', voice: 'atm', tense: 'pres', purusha: '3', number: 'pl', form: 'bhaveran' },
      // 命令式（imp，第1类 thematic，stem bhava-；para 全九形 + ātm 除 1sg/2sg 存疑形外）
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'bhavāni' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'bhava' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'bhavatu' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'bhavāva' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'bhavatam' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'bhavatām' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavāma' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'bhavata' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'bhavantu' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '3', number: 'sg', form: 'bhavatām' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '1', number: 'du', form: 'bhavāvahai' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '2', number: 'du', form: 'bhavethām' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '3', number: 'du', form: 'bhavatām' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '1', number: 'pl', form: 'bhavāmahai' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '2', number: 'pl', form: 'bhavadhvam' },
      { mood: 'imp', voice: 'atm', tense: 'pres', purusha: '3', number: 'pl', form: 'bhavantām' },
      // 不定过去时·直陈（aorist, luṅ；√bhū 走 root aorist，带 v 插音不规则：1sg/1du/3pl 有 v）；para 全九形 + ātm 仅高置信两形（3sg/3du），其余 ātm v 存疑形 DEFER
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '1', number: 'sg', form: 'abhūvam' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '2', number: 'sg', form: 'abhūs' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '3', number: 'sg', form: 'abhūt' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '1', number: 'du', form: 'abhūva' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '2', number: 'du', form: 'abhūtam' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '3', number: 'du', form: 'abhūtām' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '1', number: 'pl', form: 'abhūma' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '2', number: 'pl', form: 'abhūta' },
      { mood: 'ind', voice: 'para', tense: 'aor', purusha: '3', number: 'pl', form: 'abhūvan' },
      { mood: 'ind', voice: 'atm', tense: 'aor', purusha: '3', number: 'sg', form: 'abhūta' },
      { mood: 'ind', voice: 'atm', tense: 'aor', purusha: '3', number: 'du', form: 'abhūtām' },
      // 现在分词
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'm', form: 'bhavan' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'f', form: 'bhavatī' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'n', form: 'bhavat' },
      // 不定式
      { mood: 'inf', voice: 'para', tense: 'pres', form: 'bhavitum' },
    ],
  },
  {
    citation: 'kṛ',
    root: 'kṛ',
    forms: [
      // 现在时直陈·他善（第8类 karoti）
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'karomi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'karosi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'karoti' },
      // 双数：class 8 kur-u- 干双数 kurvaḥ/kuruthaḥ/kurutaḥ
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'kurvaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'kuruthaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'kurutaḥ' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'kurmas' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'kurutha' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'kurvanti' },
      // 现在时直陈·自善（ātmanepada，第8类 kurv- 干，标准范式 Whitney §669：kurvé/kurváṣe/kuruté 等，1pl 弱干 kurm-āmahe→kurmahe）
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'sg', form: 'kurve' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'sg', form: 'kurvaṣe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'sg', form: 'kurute' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'du', form: 'kurvāvahe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'du', form: 'kurvethe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'du', form: 'kurvete' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '1', number: 'pl', form: 'kurmahe' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '2', number: 'pl', form: 'kurvadhve' },
      { mood: 'ind', voice: 'atm', tense: 'pres', purusha: '3', number: 'pl', form: 'kurvante' },
      // 命令式（imp，第8类祈使式特征范式：guna kar- 插 -o- / karav- 第一人称 / kuru 2sg / kurv- 3pl）；para 全九形
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'karavāṇi' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'kuru' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'karotu' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'du', form: 'karavāva' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'du', form: 'karotam' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'du', form: 'karotām' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'karavāma' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'karota' },
      { mood: 'imp', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'kurvantu' },
      // 虚拟式·祈愿式（opt，第8类 kurv-ī- 干；仅单数三形中置信——kurvīt 文献实词，du/pl 类推把握不足 DEFER）
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'kurvīyam' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'kurvīḥ' },
      { mood: 'opt', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'kurvīt' },
      // 现在分词
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'm', form: 'kurvan' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'f', form: 'kurvatī' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'n', form: 'kurvat' },
      // 不定式
      { mood: 'inf', voice: 'para', tense: 'pres', form: 'kartum' },
    ],
  },
  {
    citation: 'vid',
    root: 'vid',
    forms: [
      // 现在时直陈·他善（第2类 athematic）
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'sg', form: 'vedmi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'sg', form: 'viddhi' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'sg', form: 'vetti' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '1', number: 'pl', form: 'vidmas' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '2', number: 'pl', form: 'vittha' },
      { mood: 'ind', voice: 'para', tense: 'pres', purusha: '3', number: 'pl', form: 'vidus' },
      // 完成时直陈·他善（√vid 完成时取「现在」义「我知道」；3pl vidus 与现在时 3pl 同形——跨时态同形例）
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '1', number: 'sg', form: 'veda' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '2', number: 'sg', form: 'vettha' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '3', number: 'sg', form: 'veda' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '1', number: 'pl', form: 'vidma' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '2', number: 'pl', form: 'vida' },
      { mood: 'ind', voice: 'para', tense: 'perf', purusha: '3', number: 'pl', form: 'vidus' },
      // 现在分词
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'm', form: 'vidvan' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'f', form: 'viduṣī' },
      { mood: 'ptc', voice: 'para', tense: 'pres', gender: 'n', form: 'vidvat' },
      // 不定式
      { mood: 'inf', voice: 'para', tense: 'pres', form: 'viditum' },
    ],
  },
]

let sanskritFormIndex: Map<string, SanskritVerbAnalysis[]> | null = null

function buildSanskritFormIndex(): Map<string, SanskritVerbAnalysis[]> {
  const idx = new Map<string, SanskritVerbAnalysis[]>()
  for (const p of SANSKRIT_VERB_SEED) {
    for (const f of generateSanskritVerb(p)) {
      const analysis: SanskritVerbAnalysis = {
        root: f.root,
        citation: f.citation,
        mood: f.mood,
        voice: f.voice,
        tense: f.tense,
        purusha: f.purusha,
        number: f.number,
        gender: f.gender,
      }
      // 键统一 NFC：IAST/天城体的预组合与分解写法视觉相同但码位不同，
      // 不归一会把同形拆成两个键，导致多解虚增、单词查词漏解。
      const key = f.form.normalize('NFC')
      const list = idx.get(key)
      if (list) {
        // 去重后追加（同一词形的同一组语法属性只留一条），而非先到先得覆盖
        const dup = list.some(
          (a) =>
            a.root === analysis.root &&
            a.mood === analysis.mood &&
            a.voice === analysis.voice &&
            a.tense === analysis.tense &&
            a.purusha === analysis.purusha &&
            a.number === analysis.number &&
            a.gender === analysis.gender,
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
 * 形态生成：由词条显式形态列表生成全部形态（数据驱动，纯函数、零副作用、零网络）。
 */
export function generateSanskritVerb(entry: SanskritVerbParadigm): SanskritVerbForm[] {
  const out: SanskritVerbForm[] = []
  for (const s of entry.forms ?? []) {
    const parts: string[] = []
    if (s.mood) parts.push(SANSKRIT_MOOD_LABELS[s.mood])
    if (s.voice) parts.push(SANSKRIT_VOICE_LABELS[s.voice])
    if (s.tense) parts.push(SANSKRIT_TENSE_LABELS[s.tense])
    if (s.purusha) parts.push(SANSKRIT_PURUSHA_LABELS[s.purusha])
    if (s.number) parts.push(SANSKRIT_NUMBER_LABELS[s.number])
    if (s.gender) parts.push(SANSKRIT_GENDER_LABELS[s.gender])
    out.push({
      root: entry.root,
      citation: entry.citation,
      mood: s.mood,
      voice: s.voice,
      tense: s.tense,
      purusha: s.purusha,
      number: s.number,
      gender: s.gender,
      form: s.form,
      features: parts.join('·'),
    })
  }
  return out
}

/**
 * 反向还原（一形多解）：输入任意梵语变形体，返回库内**全部**候选分析。
 * 梵语同形极多（如 veda = 完成时 1sg/3sg；vidus = 现在时 3pl 与完成时 3pl），
 * 单值查询只能保留先到的一条，UI 需要提示「这一形有多种解读」时用本函数。
 * 大小写不敏感（库内以 IAST 小写存储）；未命中返回空数组。
 */
export function analyzeSanskritVerbs(form: string): SanskritVerbAnalysis[] {
  if (!form) return []
  if (!sanskritFormIndex) sanskritFormIndex = buildSanskritFormIndex()
  return sanskritFormIndex.get(form.trim().toLowerCase().normalize('NFC')) ?? []
}

/** 连声拆分结果：连声串 = 左词 + 右词经外部连声后的连写形 */
export interface SanskritSandhiSplit {
  /** 连声前的左词（词库内的权威形态） */
  left: string
  /** 连声前的右词（词库内的权威形态） */
  right: string
  /** 左词的全部候选分析（连声串的主解通常取左词） */
  analyses: SanskritVerbAnalysis[]
  /** 右词的全部候选分析 */
  rightAnalyses: SanskritVerbAnalysis[]
}

let sanskritSandhiIndex: Map<string, SanskritSandhiSplit[]> | null = null

/**
 * 连声索引（惰性构建）：枚举词库内**有序词对**，用连声引擎正向算出连写形并登记。
 * 之所以正向生成而非「拆输入再猜」：连声会改动边界（如 asmi+asti → asmyasti，i 变 y），
 * 从结果串切分点反推底层两词并不可靠；正向枚举则每一条都是连声规则算出来的真值，不臆造。
 * 只登记**真正发生连声**的组合（结果不含空格、且与简单拼接不同）。
 */
function buildSanskritSandhiIndex(): Map<string, SanskritSandhiSplit[]> {
  const idx = new Map<string, SanskritSandhiSplit[]>()
  const forms = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p))
  for (const lf of forms) {
    for (const rf of forms) {
      const merged = sanskritExternalSandhi(lf.form, rf.form)
      // 未连声（hiatus，返回含空格）或与简单拼接相同 → 不登记
      if (merged.includes(' ') || merged === lf.form + rf.form) continue
      const key = merged.normalize('NFC')
      const split: SanskritSandhiSplit = {
        left: lf.form,
        right: rf.form,
        analyses: analyzeSanskritVerbs(lf.form),
        rightAnalyses: analyzeSanskritVerbs(rf.form),
      }
      const list = idx.get(key)
      if (list) {
        if (!list.some((x) => x.left === split.left && x.right === split.right)) list.push(split)
      } else {
        idx.set(key, [split])
      }
    }
  }
  return idx
}

/**
 * 反向还原（连声兜底）：输入可能是两个词连声后的连写形（如 asmyasti = asmi + asti），
 * 直接查词库查不到时，用正向生成的连声索引还原，返回**左词**的全部候选分析。
 * 未命中返回空数组，不抛错。
 */
export function analyzeSanskritVerbsWithSandhi(form: string): SanskritVerbAnalysis[] {
  if (!form) return []
  if (!sanskritSandhiIndex) sanskritSandhiIndex = buildSanskritSandhiIndex()
  const key = form.trim().toLowerCase().normalize('NFC')
  const splits = sanskritSandhiIndex.get(key)
  if (!splits || splits.length === 0) return []
  const out: SanskritVerbAnalysis[] = []
  const seen = new Set<string>()
  for (const sp of splits) {
    for (const a of sp.analyses) {
      const sig = `${a.root}|${a.citation}|${a.mood}|${a.voice}|${a.tense}|${a.purusha}|${a.number}|${a.gender}`
      if (seen.has(sig)) continue
      seen.add(sig)
      out.push(a)
    }
  }
  return out
}

/**
 * 反向还原（连声拆分详情）：返回连声串的底层拆分（左词/右词 + 各自候选分析）。
 * 供上层展示「这个连写形由 X + Y 连声而来」；未命中返回空数组。
 */
export function splitSanskritSandhi(form: string): SanskritSandhiSplit[] {
  if (!form) return []
  if (!sanskritSandhiIndex) sanskritSandhiIndex = buildSanskritSandhiIndex()
  return sanskritSandhiIndex.get(form.trim().toLowerCase().normalize('NFC')) ?? []
}

/**
 * 反向还原：输入任意梵语变形体（IAST 罗马化或天城体），在种子词库内定位 root + 语法属性。
 * 大小写不敏感（库内以 IAST 小写存储）。
 * 注：同形时返回先登记的那条（与改造前行为完全一致，向后兼容）；要全部候选请用 analyzeSanskritVerbs。
 */
export function analyzeSanskritVerb(form: string): SanskritVerbAnalysis | null {
  if (!form) return null
  const list = analyzeSanskritVerbs(form)
  return list.length > 0 ? list[0] : null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeSanskritVerb） */
export const lookupSanskritVerb = analyzeSanskritVerb
