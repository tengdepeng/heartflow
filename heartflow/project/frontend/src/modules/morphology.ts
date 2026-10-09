// ============================================================
// 古典语引 · 词法形态引擎（拉丁语名词，规则词）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」（超越欧陆的核心差异化）
// 纯函数 + 数据驱动范式表；宪法红线：全本地静态数据，绝不联网、不硬编码密钥
// 波次①切片1：5 变格（规则词）形态自动生成 + 反向还原（内置种子词库）+ 语法属性标注
// DEFER（后续波次/子切片）：动词变位、不规则词、古希腊/梵语、易混淆形态标记 UI、
//   规则录入 UI、与三维 FSRS / 磨耳朵 / 欧路查词弹层联动
// ============================================================

export type LatinCase = 'nom' | 'voc' | 'acc' | 'gen' | 'dat' | 'abl'
export type LatinNumber = 'sg' | 'pl'
export type LatinGender = 'm' | 'f' | 'n'

/** 单个形态（已生成或反向解析结果） */
export interface LatinNounForm {
  lemma: string
  declension: 1 | 2 | 3 | 4 | 5
  gender: LatinGender
  case: LatinCase
  number: LatinNumber
  form: string
  features: string
}

/** 反向还原结果（输入任意变形体 → 定位原形 + 语法属性） */
export interface LatinNounAnalysis {
  lemma: string
  declension: 1 | 2 | 3 | 4 | 5
  gender: LatinGender
  case: LatinCase
  number: LatinNumber
}

/** 词条（生成用；第三变格需显式词干，其余由主格单数词尾推导） */
export interface LatinNounEntry {
  lemma: string
  declension: 1 | 2 | 3 | 4 | 5
  gender: LatinGender
  /** 仅第三变格需要：词干（去除不规则主格词尾） */
  stem?: string
}

// ---- 语法属性中文标签（供 UI 展示） ----
export const LATIN_CASE_LABELS: Record<LatinCase, string> = {
  nom: '主格',
  voc: '呼格',
  acc: '宾格',
  gen: '属格',
  dat: '与格',
  abl: '夺格',
}
export const LATIN_NUMBER_LABELS: Record<LatinNumber, string> = { sg: '单数', pl: '复数' }
export const LATIN_GENDER_LABELS: Record<LatinGender, string> = {
  m: '阳性',
  f: '阴性',
  n: '中性',
}

// ---- 12 槽顺序：nom/voc/acc/gen/dat/abl × sg/pl ----
const CASES: LatinCase[] = [
  'nom', 'voc', 'acc', 'gen', 'dat', 'abl',
  'nom', 'voc', 'acc', 'gen', 'dat', 'abl',
]
const NUMBERS: LatinNumber[] = [
  'sg', 'sg', 'sg', 'sg', 'sg', 'sg',
  'pl', 'pl', 'pl', 'pl', 'pl', 'pl',
]

/**
 * 各变格 × 各性别的 12 词尾；null 表示「直接用 lemma（主格/中性格特殊形态）」。
 * 第一/二/四/五变格可由「lemma 去主格单数词尾」得词干；第三变格用显式词干。
 */
type SuffixRow = [string | null, string | null, string | null, string | null, string | null, string | null, string | null, string | null, string | null, string | null, string | null, string | null]
interface DeclTable {
  suffixes: Record<LatinGender, SuffixRow>
  /** 主格单数词尾长度（用于由 lemma 推导词干；第三变格不依赖） */
  nomSgEndLen: Record<LatinGender, number>
}

const DECL: Record<1 | 2 | 3 | 4 | 5, DeclTable> = {
  // 第一变格（仅阴性，阳/通按同表处理）
  1: {
    nomSgEndLen: { f: 1, m: 1, n: 1 },
    suffixes: {
      f: ['a', 'a', 'am', 'ae', 'ae', 'a', 'ae', 'ae', 'as', 'arum', 'is', 'is'],
      m: ['a', 'a', 'am', 'ae', 'ae', 'a', 'ae', 'ae', 'as', 'arum', 'is', 'is'],
      n: ['a', 'a', 'am', 'ae', 'ae', 'a', 'ae', 'ae', 'as', 'arum', 'is', 'is'],
    },
  },
  // 第二变格：阳 -us / 中 -um
  2: {
    nomSgEndLen: { m: 2, f: 2, n: 2 },
    suffixes: {
      m: ['us', 'e', 'um', 'i', 'o', 'o', 'i', 'i', 'os', 'orum', 'is', 'is'],
      f: ['us', 'e', 'um', 'i', 'o', 'o', 'i', 'i', 'os', 'orum', 'is', 'is'],
      n: ['um', 'um', 'um', 'i', 'o', 'o', 'a', 'a', 'a', 'orum', 'is', 'is'],
    },
  },
  // 第三变格（辅音/ī-词干，简化；null 处直接用 lemma）。词干需显式给出。
  3: {
    nomSgEndLen: { m: 0, f: 0, n: 0 },
    suffixes: {
      // 阳/阴：主格·呼格=lemma；属/与/夺按词干；宾单 -em；复 -es / -um / -ibus
      m: [null, null, 'em', 'is', 'i', 'e', 'es', 'es', 'es', 'um', 'ibus', 'ibus'],
      f: [null, null, 'em', 'is', 'i', 'e', 'es', 'es', 'es', 'um', 'ibus', 'ibus'],
      // 中：主·呼·宾单=lemma；夺单=词干+e（corpore）；宾复=词干+a；其余同
      n: [null, null, null, 'is', 'i', 'e', 'a', 'a', 'a', 'um', 'ibus', 'ibus'],
    },
  },
  // 第四变格：阳 -us / 中 -u
  4: {
    nomSgEndLen: { m: 2, f: 2, n: 1 },
    suffixes: {
      m: ['us', 'us', 'um', 'us', 'ui', 'u', 'us', 'us', 'us', 'uum', 'ibus', 'ibus'],
      f: ['us', 'us', 'um', 'us', 'ui', 'u', 'us', 'us', 'us', 'uum', 'ibus', 'ibus'],
      n: ['u', 'u', 'u', 'us', 'ui', 'u', 'ua', 'ua', 'ua', 'uum', 'ibus', 'ibus'],
    },
  },
  // 第五变格（仅阴性，少数阳/通按同表处理）：词干 + -e/-ei/-es
  5: {
    nomSgEndLen: { m: 2, f: 2, n: 2 },
    suffixes: {
      f: ['es', 'es', 'em', 'ei', 'ei', 'e', 'es', 'es', 'es', 'erum', 'ebus', 'ebus'],
      m: ['es', 'es', 'em', 'ei', 'ei', 'e', 'es', 'es', 'es', 'erum', 'ebus', 'ebus'],
      n: ['es', 'es', 'em', 'ei', 'ei', 'e', 'es', 'es', 'es', 'erum', 'ebus', 'ebus'],
    },
  },
}

function featureLabel(c: LatinCase, n: LatinNumber, g: LatinGender): string {
  return `${LATIN_CASE_LABELS[c]}·${LATIN_NUMBER_LABELS[n]}·${LATIN_GENDER_LABELS[g]}`
}

function deriveStem(lemma: string, declension: 1 | 2 | 3 | 4 | 5, gender: LatinGender): string {
  if (declension === 3) return '' // 第三变格由调用方显式给词干
  const len = DECL[declension].nomSgEndLen[gender]
  return lemma.slice(0, Math.max(0, lemma.length - len))
}

/**
 * 形态生成：由词条生成全部 12 个形态（6 格 × 2 数）并标注语法属性。
 * 纯函数、零副作用、零网络。
 */
export function generateLatinNoun(entry: LatinNounEntry): LatinNounForm[] {
  const table = DECL[entry.declension]
  const suffixes = table.suffixes[entry.gender]
  const stem =
    entry.declension === 3
      ? (entry.stem ?? '')
      : deriveStem(entry.lemma, entry.declension, entry.gender)

  const forms: LatinNounForm[] = []
  for (let i = 0; i < 12; i++) {
    const suffix = suffixes[i]
    const form = suffix === null ? entry.lemma : stem + suffix
    forms.push({
      lemma: entry.lemma,
      declension: entry.declension,
      gender: entry.gender,
      case: CASES[i],
      number: NUMBERS[i],
      form: form.toLowerCase(),
      features: featureLabel(CASES[i], NUMBERS[i], entry.gender),
    })
  }
  return forms
}

// ---- 内置种子词库（拉丁语常用名词，覆盖 5 变格；后续波次扩数据，不动引擎） ----
export const LATIN_NOUN_SEED_LEXICON: LatinNounEntry[] = [
  { lemma: 'mensa', declension: 1, gender: 'f' }, // 桌
  { lemma: 'puella', declension: 1, gender: 'f' }, // 女孩
  { lemma: 'dominus', declension: 2, gender: 'm' }, // 主人
  { lemma: 'servus', declension: 2, gender: 'm' }, // 奴隶
  { lemma: 'regnum', declension: 2, gender: 'n' }, // 王国
  { lemma: 'rex', declension: 3, gender: 'm', stem: 'reg' }, // 王
  { lemma: 'civitas', declension: 3, gender: 'f', stem: 'civitat' }, // 国家
  { lemma: 'corpus', declension:3, gender: 'n', stem: 'corpor' }, // 身体
  { lemma: 'census', declension: 4, gender: 'm' }, // 统计
  { lemma: 'cornu', declension: 4, gender: 'n' }, // 角
  { lemma: 'res', declension: 5, gender: 'f' }, // 事物
  { lemma: 'dies', declension: 5, gender: 'm' }, // 日
]

let formIndex: Map<string, LatinNounAnalysis> | null = null

function buildFormIndex(): Map<string, LatinNounAnalysis> {
  const idx = new Map<string, LatinNounAnalysis>()
  for (const entry of LATIN_NOUN_SEED_LEXICON) {
    for (const f of generateLatinNoun(entry)) {
      if (!idx.has(f.form)) {
        idx.set(f.form, {
          lemma: f.lemma,
          declension: f.declension,
          gender: f.gender,
          case: f.case,
          number: f.number,
        })
      }
    }
  }
  return idx
}

/**
 * 反向还原：输入任意变形体（大小写不敏感），在种子词库内定位原形 + 语法属性。
 * 未收录词形返回 null（DEFER：接谷子典权威词库 / 用户词库后可覆盖更广）。
 */
export function analyzeLatinNoun(form: string): LatinNounAnalysis | null {
  if (!form) return null
  if (!formIndex) formIndex = buildFormIndex()
  return formIndex.get(form.trim().toLowerCase()) ?? null
}

/** 别名，语义等价（查词弹层/词库接入时统一用 analyzeLatinNoun） */
export const lookupLatinNoun = analyzeLatinNoun
