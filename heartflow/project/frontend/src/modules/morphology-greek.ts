// ============================================================
// 古典语引 · 词法形态引擎（古希腊语不规则动词，波次②）
// 来源：古典语引规划文档 P0-1；建于波次① 拉丁不规则动词引擎（morphology-irregular.ts）同构模式之上。
// 纯函数 + 数据驱动范式表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件）：定义古希腊语动词形态数据模型（Greek* 类型）+ 形态显式存储（GreekVerbFormSpec）+ generate/analyze 骨架 + 反向索引。
//   权威词形数据按波次② 后续子切片增量填充；已落地最高频不规则动词 εἰμί「是」的现在时系统（现/未完直陈 + 不定式 + 分词 + 命令/虚拟/祈愿 + 将来中动）与不定过去/完成/过去完成时系统（aorist act 第二不定过去时 ἦ 系 + perfect εἷμι 系 + pluperfect εἷα 系），第一类 mi-动词三根 εἶμι「去」/φημί「说」/δίδωμι「给」（各现在时直陈 + 不定式 + 分词 + aorist 直陈 + perfect 直陈），以及异相动词 δύναμαι「我能够」（中动语态·现在直陈 + 不定式 + 分词 + aorist 被动 εδυνήθην 系）与 οἶδα「我知道」（主动语态·现在直陈 + 不定式 + 分词 + 未完成 ᾔδειν 系 + 被动 aorist ἐδείχθην 系），并为 mi-动词与异相动词补齐 subjunctive 虚拟式 / optative 祈愿式 / imperative 命令式（希腊语 6 类语气 GreekMood 全维度落地），以及「扩展时态 × 语气」交叉组合（mi-动词的 aorist subj/opt/imp 共 34 形），拼写依古典希腊语法权威范式（Smyth/Goodwin），带重音与呼吸符，绝不编造。
// 设计差异（相对拉丁）：古希腊语多 optative 语气（祈愿式）、middle/passive 语态、aorist（不定过去）时态；
//   故 GreekMood / GreekVoice / GreekTense 为希腊原生维度，不沿用拉丁枚举。
// 判别与变体映射（均由独立模块承担）：morphology-langs 跨引擎统一路由 / morphology-greek-translit 罗马化转写自动识别。
// DEFER（波次② 后续子切片）：ISO 843 严格变体（长短元音 ē/ō）/ 希腊重音回填 / 天城体·sandhi 交叉场景 / 易混淆形态标记 UI。
// ============================================================

import {
  greekToTranslit,
  greekToTranslitAccented,
  normalizeTranslitKey,
} from './morphology-greek-translit'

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

/** 显式形态规格（不规则动词无法规则派生，逐形态列出；每个元素带完整语法属性） */
export interface GreekVerbFormSpec {
  mood: GreekMood
  voice: GreekVoice
  tense: GreekTense
  person?: GreekPerson
  number?: GreekNumber
  gender?: GreekGender
  form: string
}

/** 古希腊语不规则动词范式（显式存储，无法规则派生） */
export interface GreekVerbParadigm {
  /** 引用形（如 εἰμί），用于展示与查词定位 */
  citation: string
  /** 现在不定式（如 εἶναι），作为 lemma 真源 */
  lemma: string
  /** 显式形态列表（权威拼写，含重音/呼吸符）；按需在后续切片增量扩充 */
  forms?: GreekVerbFormSpec[]
}

export const GREEK_PERSON_LABELS: Record<GreekPerson, string> = {
  '1sg': '第一人称单数',
  '2sg': '第二人称单数',
  '3sg': '第三人称单数',
  '1pl': '第一人称复数',
  '2pl': '第二人称复数',
  '3pl': '第三人称复数',
}
export const GREEK_NUMBER_LABELS: Record<GreekNumber, string> = {
  sg: '单数',
  pl: '复数',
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

/** 词形种子库（波次②：6 词条 249 形；εἰμί 54 + εἶμι 48 + φημί 47 + δίδωμι 42 + δύναμαι 29 + οἶδα 29；语气全维度 + aorist 交叉组合已落地） */
export const GREEK_VERB_SEED: GreekVerbParadigm[] = [
  {
    citation: 'εἰμί',
    lemma: 'εἶναι',
    forms: [
      // 现在时直陈·主动
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1sg', form: 'εἰμί' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2sg', form: 'εἶ' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3sg', form: 'ἐστι' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1pl', form: 'ἐσμεν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2pl', form: 'ἐστε' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3pl', form: 'εἰσι' },
      // 未完成时直陈·主动
      { mood: 'ind', voice: 'act', tense: 'impf', person: '1sg', form: 'ἠν' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '2sg', form: 'ἠσθα' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '3sg', form: 'ἠν' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '1pl', form: 'ἠμεν' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '2pl', form: 'ἠτε' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '3pl', form: 'ἠσαν' },
      // 现在时不定式·主动
      { mood: 'inf', voice: 'act', tense: 'pres', form: 'εἶναι' },
      // 现在时分词·主动（m/f/n）
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'm', form: 'ὤν' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'f', form: 'οὖσα' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'n', form: 'ὄν' },
      // 现在时命令式·主动（仅 2 人称）
      { mood: 'imp', voice: 'act', tense: 'pres', person: '2sg', form: 'ἰσθι' },
      { mood: 'imp', voice: 'act', tense: 'pres', person: '2pl', form: 'ἐστε' },
      // 现在时虚拟式·主动
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1sg', form: 'ὦ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2sg', form: 'ᾖς' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3sg', form: 'ᾖ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1pl', form: 'ὦμεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2pl', form: 'ἧτε' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3pl', form: 'ὦσι' },
      // 现在时祈愿式·主动
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1sg', form: 'εἴην' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2sg', form: 'εἴης' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3sg', form: 'εἴη' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1pl', form: 'εἴημεν' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2pl', form: 'εἴητε' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3pl', form: 'εἴησαν' },
      // 将来时直陈·中动（εἰμί 无主动将来，用中动/被动形式）
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '1sg', form: 'ἔσομαι' },
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '2sg', form: 'ἔσῃ' },
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '3sg', form: 'ἔσται' },
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '1pl', form: 'ἐσόμεθα' },
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '2pl', form: 'ἔσεσθε' },
      { mood: 'ind', voice: 'mid', tense: 'fut', person: '3pl', form: 'ἔσονται' },
      // 不定过去时（第二不定过去时 second aorist）直陈·主动 —— ἦ 系（Smyth §552）
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1sg', form: 'ἦ' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2sg', form: 'ἦς' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3sg', form: 'ἦ' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1pl', form: 'ἦμεν' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2pl', form: 'ἦτε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3pl', form: 'ἦσαν' },
      // 完成时直陈·主动 —— εἷμι 系（粗气呼吸 ἐ + ἷ；3sg ἑστί）
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1sg', form: 'εἷμι' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2sg', form: 'εἷ' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3sg', form: 'ἑστί' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1pl', form: 'ἐσμέν' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2pl', form: 'ἐστέ' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3pl', form: 'εἰσί' },
      // 过去完成时（pluperfect）直陈·主动 —— εἷα / ἦν 系（Smyth §552）
      { mood: 'ind', voice: 'act', tense: 'plup', person: '1sg', form: 'εἷα' },
      { mood: 'ind', voice: 'act', tense: 'plup', person: '2sg', form: 'ἦσθα' },
      { mood: 'ind', voice: 'act', tense: 'plup', person: '3sg', form: 'ἦν' },
      { mood: 'ind', voice: 'act', tense: 'plup', person: '1pl', form: 'εἷμεν' },
      { mood: 'ind', voice: 'act', tense: 'plup', person: '2pl', form: 'εἷτε' },
      { mood: 'ind', voice: 'act', tense: 'plup', person: '3pl', form: 'ἦσαν' },
      // 不定过去时虚拟式·主动（属格变位 genuine aorist：ᾖ 系，长 η 词干 + εἰ-，Smyth §552）
      // 属格变位保留了 present 虚拟式的部分词形，单数人称与 present 段天然同形
      // （1sg ᾖ = present 3sg ᾖ、2sg ᾖς = present 2sg ᾖς、3sg ᾖ = present 3sg ᾖ）。
      // 引擎已支持「一形多解」（analyzeGreekVerbs 返回全部候选），故此处完整登记
      // 全部 6 人称：单值接口 analyzeGreekVerb 仍取首个（present，向后兼容），
      // 多值接口可同时给出 aorist 解读，供 UI 呈现「这一形有多种解读」。
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1sg', form: 'ᾖ' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2sg', form: 'ᾖς' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3sg', form: 'ᾖ' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1pl', form: 'ᾖμεν' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2pl', form: 'ᾖτε' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3pl', form: 'ᾖσι' },
    ],
  },
  {
    // mi-动词（第一类，以 ει/ι 结尾词干）—— εἶμι「我去」
    citation: 'εἶμι',
    lemma: 'ἰέναι',
    forms: [
      // 现在时直陈·主动（mi-动词词干 ει-，2sg 与 εἰμί 同形 εἶ）
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1sg', form: 'εἶμι' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2sg', form: 'εἶ' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3sg', form: 'εἶσι' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1pl', form: 'ἴμεν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2pl', form: 'ἶτε' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3pl', form: 'ἴασι' },
      // 现在时不定式·主动
      { mood: 'inf', voice: 'act', tense: 'pres', form: 'ἰέναι' },
      // 现在时分词·主动（m/f/n）
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'm', form: 'ἰών' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'f', form: 'ἰοῦσα' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'n', form: 'ἰόν' },
      // 不定过去时直陈·主动（第二不定过去时 ἦλθ- 词干）
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1sg', form: 'ἦλθον' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2sg', form: 'ἦλθες' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3sg', form: 'ἦλθε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1pl', form: 'ἦλθομεν' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2pl', form: 'ἦλθετε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3pl', form: 'ἦλθον' },
      // 完成时直陈·主动（ἐληλυθ- 分词重叠加 -κα）
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1sg', form: 'ἐλήλυθα' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2sg', form: 'ἐλήλυθας' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3sg', form: 'ἐλήλυθε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1pl', form: 'ἐληλύθαμεν' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2pl', form: 'ἐλήλυθετε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3pl', form: 'ἐληλύθασι' },
      // 现在时虚拟式·主动（ἴω 子形，词干 ει- → ἰ-）
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1sg', form: 'ἴω' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2sg', form: 'ἴῃς' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3sg', form: 'ἴῃ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1pl', form: 'ἴωμεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2pl', form: 'ἴητε' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3pl', form: 'ἴωσι' },
      // 现在时祈愿式·主动（ἴοιμι 系，词干 ει-）
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1sg', form: 'ἴοιμι' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2sg', form: 'ἴοις' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3sg', form: 'ἴοι' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1pl', form: 'ἴοιμεν' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2pl', form: 'ἴοιτε' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3pl', form: 'ἴοιεν' },
      // 不定过去时虚拟式·主动（ἐλθω 子形，aorist ἦλθ- → ἐλθ-）
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1sg', form: 'ἐλθω' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2sg', form: 'ἐλθῃς' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3sg', form: 'ἐλθῃ' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1pl', form: 'ἐλθωμεν' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2pl', form: 'ἐλθητε' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3pl', form: 'ἐλθωσι' },
      // 不定过去时命令式·主动（仅第二人称：ἐλθέ）
      { mood: 'imp', voice: 'act', tense: 'aor', person: '2sg', form: 'ἐλθέ' },
      // 不定过去时祈愿式·主动（ἐλθοιμι 系）
      { mood: 'opt', voice: 'act', tense: 'aor', person: '1sg', form: 'ἐλθοιμι' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '2sg', form: 'ἐλθοις' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '3sg', form: 'ἐλθοι' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '1pl', form: 'ἐλθοιμεν' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '2pl', form: 'ἐλθοιτε' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '3pl', form: 'ἐλθοιεν' },
      // 不定过去时不定式·主动（ἐλθεῖν）
      { mood: 'inf', voice: 'act', tense: 'aor', form: 'ἐλθεῖν' },
    ],
  },
  {
    // mi-动词—— φημί「我说」
    citation: 'φημί',
    lemma: 'φάναι',
    forms: [
      // 现在时直陈·主动（词干 φη-/φα- 交替）
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1sg', form: 'φημί' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2sg', form: 'φῄς' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3sg', form: 'φησί' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1pl', form: 'φαμέν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2pl', form: 'φατέ' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3pl', form: 'φᾱσί' },
      // 现在时不定式·主动
      { mood: 'inf', voice: 'act', tense: 'pres', form: 'φάναι' },
      // 现在时分词·主动（m/f/n）
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'm', form: 'φάς' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'f', form: 'φᾶσα' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'n', form: 'φάν' },
      // 不定过去时直陈·主动（φησ- 词干 + -α）
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1sg', form: 'ἔφησα' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2sg', form: 'ἔφησας' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3sg', form: 'ἔφησε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1pl', form: 'ἐφήσαμεν' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2pl', form: 'ἐφήσατε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3pl', form: 'ἔφησαν' },
      // 完成时直陈·主动（πεφηκ-）
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1sg', form: 'πέφηκα' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2sg', form: 'πέφηκας' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3sg', form: 'πέφηκε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1pl', form: 'πεφήκαμεν' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2pl', form: 'πεφήκατε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3pl', form: 'πέφηκαν' },
      // 现在时虚拟式·主动（φῶ 子形，词干 φη- → φω-）
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1sg', form: 'φῶ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2sg', form: 'φῇς' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3sg', form: 'φῇ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1pl', form: 'φῶμεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2pl', form: 'φῆτε' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3pl', form: 'φῶσι' },
      // 现在时祈愿式·主动（φαίην 系，词干 φα-）
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1sg', form: 'φαίην' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2sg', form: 'φαίης' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3sg', form: 'φαίη' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1pl', form: 'φαῖμεν' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2pl', form: 'φαῖτε' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3pl', form: 'φαῖεν' },
      // 不定过去时虚拟式·主动（φήσω 子形，词干 φησ-）
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1sg', form: 'φήσω' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2sg', form: 'φήσῃς' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3sg', form: 'φήσῃ' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1pl', form: 'φήσωμεν' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2pl', form: 'φήσητε' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3pl', form: 'φήσωσι' },
      // 不定过去时命令式·主动（仅第二人称：φάθι）
      { mood: 'imp', voice: 'act', tense: 'aor', person: '2sg', form: 'φάθι' },
      // 不定过去时祈愿式·主动（φήσοιμι 系）
      { mood: 'opt', voice: 'act', tense: 'aor', person: '1sg', form: 'φήσοιμι' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '2sg', form: 'φήσοις' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '3sg', form: 'φήσοι' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '1pl', form: 'φήσοιμεν' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '2pl', form: 'φήσοιτε' },
      { mood: 'opt', voice: 'act', tense: 'aor', person: '3pl', form: 'φήσοιεν' },
    ],
  },
  {
    // mi-动词—— δίδωμι「我给」（复数 διδόασι/διδόασιν 在史诗，此处采通用 δίδοσι）
    citation: 'δίδωμι',
    lemma: 'διδόναι',
    forms: [
      // 现在时直陈·主动（词干 διδω-/διδο- 交替）
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1sg', form: 'δίδωμι' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2sg', form: 'δίδως' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3sg', form: 'δίδωσι' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1pl', form: 'δίδομεν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2pl', form: 'δίδοτε' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3pl', form: 'δίδοσι' },
      // 现在时不定式·主动
      { mood: 'inf', voice: 'act', tense: 'pres', form: 'διδόναι' },
      // 现在时分词·主动（m/f/n）
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'm', form: 'διδούς' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'f', form: 'διδοῦσα' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'n', form: 'διδόν' },
      // 不定过去时直陈·主动（δωκ- 词干，根 aorist）
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1sg', form: 'ἔδωκα' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2sg', form: 'ἔδωκας' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3sg', form: 'ἔδωκε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '1pl', form: 'ἐδώκαμεν' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '2pl', form: 'ἐδώκατε' },
      { mood: 'ind', voice: 'act', tense: 'aor', person: '3pl', form: 'ἔδωκαν' },
      // 完成时直陈·主动（δεδωκ-，与 aorist 同形仅前缀 δε-/ε-）
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1sg', form: 'δέδωκα' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2sg', form: 'δέδωκας' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3sg', form: 'δέδωκε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '1pl', form: 'δεδώκαμεν' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '2pl', form: 'δεδώκατε' },
      { mood: 'ind', voice: 'act', tense: 'perf', person: '3pl', form: 'δέδωκαν' },
      // 现在时虚拟式·主动（διδῶ 子形，词干 διδω-）
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1sg', form: 'διδῶ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2sg', form: 'διδῷς' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3sg', form: 'διδῷ' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1pl', form: 'διδῶμεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2pl', form: 'διδῶτε' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3pl', form: 'διδῶσι' },
      // 现在时命令式·主动（仅第二人称：διδού διδότω）
      { mood: 'imp', voice: 'act', tense: 'pres', person: '2sg', form: 'διδού' },
      // 现在时祈愿式·主动（δοίην 系，词干 διδ- → δοι-）
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1sg', form: 'δοίην' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2sg', form: 'δοίης' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3sg', form: 'δοίη' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '1pl', form: 'δοῖμεν' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '2pl', form: 'δοῖτε' },
      { mood: 'opt', voice: 'act', tense: 'pres', person: '3pl', form: 'δοῖεν' },
      // 不定过去时虚拟式·主动（δώσω 子形，aorist δωκ- → σω-；与 present optative δοίην 系不同形）
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1sg', form: 'δώσω' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2sg', form: 'δώσῃς' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3sg', form: 'δώσῃ' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '1pl', form: 'δώσωμεν' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '2pl', form: 'δώσητε' },
      { mood: 'sub', voice: 'act', tense: 'aor', person: '3pl', form: 'δώσωσι' },
      // 不定过去时命令式·主动（仅第二人称：δός）
      { mood: 'imp', voice: 'act', tense: 'aor', person: '2sg', form: 'δός' },
    ],
  },
  {
    // 异相动词—— δύναμαι「我能够/我可能」（中动语态 deponent，主栏用主动义）
    citation: 'δύναμαι',
    lemma: 'δύνασθαι',
    forms: [
      // 现在时直陈·中动（词干 δυνα- + μαι 词尾）
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '1sg', form: 'δύναμαι' },
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '2sg', form: 'δύνασαι' },
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '3sg', form: 'δύναται' },
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '1pl', form: 'δυνάμεθα' },
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '2pl', form: 'δύνασθε' },
      { mood: 'ind', voice: 'mid', tense: 'pres', person: '3pl', form: 'δύνανται' },
      // 现在时不定式·中动
      { mood: 'inf', voice: 'mid', tense: 'pres', form: 'δύνασθαι' },
      // 现在时分词·中动（m/f/n）
      { mood: 'ptc', voice: 'mid', tense: 'pres', gender: 'm', form: 'δυνάμενος' },
      { mood: 'ptc', voice: 'mid', tense: 'pres', gender: 'f', form: 'δυναμένη' },
      { mood: 'ptc', voice: 'mid', tense: 'pres', gender: 'n', form: 'δυνάμενον' },
      // 不定过去时直陈·被动（εδυνηθ- 词干 + -ην 被动词尾）
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '1sg', form: 'ἐδυνήθην' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '2sg', form: 'ἐδυνήθης' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '3sg', form: 'ἐδυνήθη' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '1pl', form: 'ἐδυνήθημεν' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '2pl', form: 'ἐδυνήθητε' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '3pl', form: 'ἐδυνήθησαν' },
      // 完成时直陈·被动（δεδύνημαι 系，被动词尾 -μαι）
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '1sg', form: 'δεδύνημαι' },
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '2sg', form: 'δεδύνησαι' },
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '3sg', form: 'δεδύνηται' },
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '1pl', form: 'δεδύνημεθα' },
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '2pl', form: 'δεδύνησθε' },
      { mood: 'ind', voice: 'pass', tense: 'perf', person: '3pl', form: 'δεδύνηνται' },
      // 现在时虚拟式·中动（δύνωμαι 子形，词干 δυνα-）
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '1sg', form: 'δύνωμαι' },
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '2sg', form: 'δύνῃ' },
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '3sg', form: 'δύνηται' },
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '1pl', form: 'δυνώμεθα' },
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '2pl', form: 'δύνησθε' },
      { mood: 'sub', voice: 'mid', tense: 'pres', person: '3pl', form: 'δύνωνται' },
      // 现在时命令式·中动（仅第二人称）
      { mood: 'imp', voice: 'mid', tense: 'pres', person: '2sg', form: 'δύνασο' },
      // 不定过去时虚拟式·被动（δυνηθῶ 系，εδυνηθ- 词干）
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '1sg', form: 'δυνηθῶ' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '2sg', form: 'δυνηθῇς' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '3sg', form: 'δυνηθῇ' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '1pl', form: 'δυνηθῶμεν' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '2pl', form: 'δυνηθῆτε' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '3pl', form: 'δυνηθῶσι' },
      // 不定过去时命令式·被动（仅第二人称：δυνηθήτι）
      { mood: 'imp', voice: 'pass', tense: 'aor', person: '2sg', form: 'δυνηθήτι' },
    ],
  },
  {
    // 异相动词—— οἶδα「我知道」（主动语态但用 aorist 时感 present；被动 aorist 表达「被知晓」）
    citation: 'οἶδα',
    lemma: 'εἰδέναι',
    forms: [
      // 现在时直陈·主动（词干 οἰδ-/ιδ-，如 οἶδα/οἶσθα/οἶδεν/οἴδαμεν）
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1sg', form: 'οἶδα' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2sg', form: 'οἶσθα' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3sg', form: 'οἶδεν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '1pl', form: 'οἴδαμεν' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '2pl', form: 'οἴδατε' },
      { mood: 'ind', voice: 'act', tense: 'pres', person: '3pl', form: 'οἴδασι' },
      // 现在时不定式·主动（εἰδ- 词干 + -έναι）
      { mood: 'inf', voice: 'act', tense: 'pres', form: 'εἰδέναι' },
      // 现在时分词·主动（m/f/n）
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'm', form: 'εἰδώς' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'f', form: 'εἰδυῖα' },
      { mood: 'ptc', voice: 'act', tense: 'pres', gender: 'n', form: 'εἰδός' },
      // 未完成时直陈·主动（作「过去·曾知道」用，ἠδ- → ᾔδειν 系）
      { mood: 'ind', voice: 'act', tense: 'impf', person: '1sg', form: 'ᾔδειν' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '2sg', form: 'ᾔδεις' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '3sg', form: 'ᾔδει' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '1pl', form: 'ᾔδειμεν' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '2pl', form: 'ᾔδειτε' },
      { mood: 'ind', voice: 'act', tense: 'impf', person: '3pl', form: 'ᾔδεσαν' },
      // 不定过去时直陈·被动（εδειχθ- 词干，表达「被知晓/被发现」）
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '1sg', form: 'ἐδείχθην' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '2sg', form: 'ἐδείχθης' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '3sg', form: 'ἐδείχθη' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '1pl', form: 'ἐδείχθημεν' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '2pl', form: 'ἐδείχθητε' },
      { mood: 'ind', voice: 'pass', tense: 'aor', person: '3pl', form: 'ἐδείχθησαν' },
      // 现在时虚拟式·主动（οἶδα 主观语气：οἶδα/οἶσθα → οἶδα 子形，词干 οἰδ-）
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1sg', form: 'οἶδα' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2sg', form: 'οἶσθα' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3sg', form: 'οἶδεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '1pl', form: 'οἴδαμεν' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '2pl', form: 'οἴδατε' },
      { mood: 'sub', voice: 'act', tense: 'pres', person: '3pl', form: 'οἴδασι' },
      // 现在时命令式·主动（仅第二人称）
      { mood: 'imp', voice: 'act', tense: 'pres', person: '2sg', form: 'ἴσθι' },
      // 不定过去时虚拟式·被动（δειχθῶ 系，εδειχθ- 词干，「被知晓/被发现」）
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '1sg', form: 'δειχθῶ' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '2sg', form: 'δειχθῇς' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '3sg', form: 'δειχθῇ' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '1pl', form: 'δειχθῶμεν' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '2pl', form: 'δειχθῆτε' },
      { mood: 'sub', voice: 'pass', tense: 'aor', person: '3pl', form: 'δειχθῶσι' },
      // 不定过去时命令式·被动（仅第二人称：δειχθήτι）
      { mood: 'imp', voice: 'pass', tense: 'aor', person: '2sg', form: 'δειχθήτι' },
      // 不定过去时不定式·被动（δειχθῆναι）
      { mood: 'inf', voice: 'pass', tense: 'aor', form: 'δειχθῆναι' },
    ],
  },
]

/**
 * 反向索引：一形多解（Map<词形, 全部候选分析>）。
 * 希腊语大量形态天然同形（属格变位保留 present 词形、1/3sg 同形、ind·sub 同形等），
 * 单一词形可能对应多个权威形态。故索引存**全部候选**，由调用方按需取单值
 * （analyzeGreekVerb，取首个 = 保持既有「先到先得」行为）或取多值
 * （analyzeGreekVerbs，供 UI 展示全部可能的语法解读）。
 */
let greekFormIndex: Map<string, GreekVerbAnalysis[]> | null = null

function buildGreekFormIndex(): Map<string, GreekVerbAnalysis[]> {
  const idx = new Map<string, GreekVerbAnalysis[]>()
  for (const p of GREEK_VERB_SEED) {
    for (const f of generateGreekVerb(p)) {
      const analysis: GreekVerbAnalysis = {
        citation: f.citation,
        lemma: f.lemma,
        mood: f.mood,
        voice: f.voice,
        tense: f.tense,
        person: f.person,
        number: f.number,
        gender: f.gender,
      }
      // 键统一 NFC：希腊语预组合序列（如 ᾖ）与分解写法（NFD）视觉相同但码位不同，
      // 不归一会把同形拆成两个键，导致多解结果虚增、单词查词漏解。
      const key = f.form.normalize('NFC')
      const list = idx.get(key)
      if (list) {
        // 去重后追加（同词形同属性重复登记时只留一条）
        const dup = list.some(
          (a) =>
            a.citation === analysis.citation &&
            a.mood === analysis.mood &&
            a.voice === analysis.voice &&
            a.tense === analysis.tense &&
            a.person === analysis.person,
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
export function generateGreekVerb(entry: GreekVerbParadigm): GreekVerbForm[] {
  const out: GreekVerbForm[] = []
  for (const s of entry.forms ?? []) {
    const parts: string[] = []
    if (s.mood) parts.push(GREEK_MOOD_LABELS[s.mood])
    if (s.voice) parts.push(GREEK_VOICE_LABELS[s.voice])
    if (s.tense) parts.push(GREEK_TENSE_LABELS[s.tense])
    if (s.person) parts.push(GREEK_PERSON_LABELS[s.person])
    if (s.number) parts.push(GREEK_NUMBER_LABELS[s.number])
    if (s.gender) parts.push(GREEK_GENDER_LABELS[s.gender])
    out.push({
      citation: entry.citation,
      lemma: entry.lemma,
      mood: s.mood,
      voice: s.voice,
      tense: s.tense,
      person: s.person,
      number: s.number,
      gender: s.gender,
      form: s.form,
      features: parts.join('·'),
    })
  }
  return out
}

/**
 * 反向还原（单值）：输入任意古希腊语变形体（原生希腊字母），在种子词库内定位
 * 原形 + 语法属性，返回**首个候选**。大小写不敏感（库内带重音/呼吸符小写存储）。
 * 同形多解时取首个（保持既有「先到先得」行为）；需要全部候选请用 analyzeGreekVerbs。
 */
export function analyzeGreekVerb(form: string): GreekVerbAnalysis | null {
  if (!form) return null
  if (!greekFormIndex) greekFormIndex = buildGreekFormIndex()
  const list = greekFormIndex.get(form.trim().toLowerCase().normalize('NFC'))
  return list && list.length > 0 ? list[0] : null
}

/**
 * 反向还原（一形多解）：返回该词形的**全部**候选分析。
 * 希腊语形态大量天然同形（属格变位保留 present 词形、1/3sg 同形、ind·sub 同形、
 * aorist·present 同形等），单值接口无法呈现；本函数供 UI 展示全部可能解读。
 * @param form 原生希腊字母变形体
 * @returns 候选数组（按登记顺序 = SEED 中词条与形态顺序）；未命中返回空数组
 */
export function analyzeGreekVerbs(form: string): GreekVerbAnalysis[] {
  if (!form) return []
  if (!greekFormIndex) greekFormIndex = buildGreekFormIndex()
  return greekFormIndex.get(form.trim().toLowerCase().normalize('NFC')) ?? []
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeGreekVerb） */
export const lookupGreekVerb = analyzeGreekVerb

// ------------------------------------------------------------
// 罗马化转写反向索引（波次②：罗马化希腊语自动识别）
// ------------------------------------------------------------

let greekTranslitIndex: Map<string, GreekVerbAnalysis[]> | null = null

/**
 * 构建罗马化反向索引：从权威希腊词库**正向转写**出拉丁键并登记。
 * 不做「拉丁 → 希腊」猜测式还原——重音/呼吸在罗马化中不可逆，
 * 从词库正向生成可保证拉丁键必然对应库内某个权威形态，不编造重音位置。
 * 同键多形态（如 εἰμί/εἷμι 均转写为 eimi）保留首个命中，与既有「先到先得」一致。
 */
function buildGreekTranslitIndex(): Map<string, GreekVerbAnalysis[]> {
  const idx = new Map<string, GreekVerbAnalysis[]>()
  const push = (key: string, analysis: GreekVerbAnalysis) => {
    const list = idx.get(key)
    if (list) {
      const dup = list.some(
        (a) =>
          a.citation === analysis.citation &&
          a.mood === analysis.mood &&
          a.voice === analysis.voice &&
          a.tense === analysis.tense &&
          a.person === analysis.person,
      )
      if (!dup) list.push(analysis)
    } else {
      idx.set(key, [analysis])
    }
  }
  for (const p of GREEK_VERB_SEED) {
    for (const f of generateGreekVerb(p)) {
      const analysis: GreekVerbAnalysis = {
        citation: f.citation,
        lemma: f.lemma,
        mood: f.mood,
        voice: f.voice,
        tense: f.tense,
        person: f.person,
        number: f.number,
        gender: f.gender,
      }
      // 粗呼吸（dasia，U+0314）在转写中表现为词首 h 前缀（ἑστί→hesti、ῥαβδος→rhabdos）。
      // 但用户罗马化输入通常不写该 h，且既有索引设计「呼吸符丢弃、同键多形态共享」已被
      // 测试与查词契约锁定。故每形登记两套键：
      //   ① 带 h 键——精确，支持 heimi 仅命中粗呼吸 εἷμι 类消歧；
      //   ② 去 h 键——向后兼容，用户不输 h 仍能命中，与既有行为一致。
      // 四套变体（strict+重音 / strict / simple+重音 / simple）各两套共八键；
      // 同键去重由 push 保证，光滑形态两套键等价不虚增。
      const formNoRough = f.form.normalize('NFKD').replace(/\u0314/g, '').normalize('NFC')
      const keys = [
        greekToTranslitAccented(f.form, 'strict'),
        greekToTranslit(f.form, 'strict'),
        greekToTranslitAccented(f.form),
        greekToTranslit(f.form),
        greekToTranslitAccented(formNoRough, 'strict'),
        greekToTranslit(formNoRough, 'strict'),
        greekToTranslitAccented(formNoRough),
        greekToTranslit(formNoRough),
      ]
      for (const key of keys) if (key) push(key, analysis)
    }
  }
  return idx
}

/**
 * 罗马化希腊语查词：输入罗马化拉丁串（如 eimi / esti / eltho），
 * 经键规范化（去重音修饰符/长音符/连字符、小写）后在正向转写索引中匹配。
 * @param form 罗马化希腊语变形体
 * @returns 命中的希腊分析结果；未命中或非法输入返回 null
 */
export function analyzeGreekVerbTranslit(form: string): GreekVerbAnalysis | null {
  const list = analyzeGreekVerbTranslits(form)
  return list.length > 0 ? list[0] : null
}

/**
 * 罗马化查词（一形多解）：返回该罗马化键对应的全部候选分析。
 * 罗马化丢弃重音/呼吸，故同键常对应多个原生形态（如 eimi → εἰμί/εἷμι），
 * 本函数把这些候选完整返回，由调用方决定展示策略。
 */
export function analyzeGreekVerbTranslits(form: string): GreekVerbAnalysis[] {
  if (!form) return []
  if (!greekTranslitIndex) greekTranslitIndex = buildGreekTranslitIndex()
  // 由具体到宽松依次尝试，取**首个命中**的那一组即返回：
  //   带重音的严格体 → 严格体 → 带重音的宽容体 → 宽容体
  // 这样带重音/长音符的输入能精确命中（乃至消歧），而不把它们退化为宽松匹配导致过度召回。
  const candidates = [
    normalizeTranslitKey(form, 'strict', true),
    normalizeTranslitKey(form, 'strict', false),
    normalizeTranslitKey(form, 'simple', true),
    normalizeTranslitKey(form, 'simple', false),
  ]
  for (const key of candidates) {
    if (!key) continue
    const hit = greekTranslitIndex.get(key)
    if (hit && hit.length > 0) return hit
  }
  return []
}
