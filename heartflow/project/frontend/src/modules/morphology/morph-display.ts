// 形态分析 · 展示辅助（从 MorphologyAnalysis.vue 抽出，纯数据/纯函数）
import {
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../morphology-langs'
import {
  GREEK_MOOD_LABELS, GREEK_VOICE_LABELS, GREEK_TENSE_LABELS,
  GREEK_PERSON_LABELS, GREEK_NUMBER_LABELS, GREEK_GENDER_LABELS,
  type GreekVerbAnalysis,
} from '../morphology-greek'
import {
  SANSKRIT_MOOD_LABELS, SANSKRIT_VOICE_LABELS, SANSKRIT_TENSE_LABELS,
  SANSKRIT_PURUSHA_LABELS, SANSKRIT_NUMBER_LABELS, SANSKRIT_GENDER_LABELS,
  type SanskritVerbAnalysis,
} from '../morphology-sanskrit'
import { speakClassical } from '../morphology-speech'

// 快捷示例覆盖四种已接入语言：拉丁 / 希腊 / 梵语 / 阿拉伯语。
// 阿拉伯语用词库 seed 中的 كَتَبَ「写」（过去式 3sg，可被 analyzeArabicVerbs 命中），
// 让用户一眼看到「可以输入阿拉伯语」，避免引擎接入了却无引导（借鉴台账 A4 缺口）。
export const examples = ['esti', 'ἐστι', 'asmyasti', 'eimi', 'āsa', 'كَتَبَ']

export function speakForm(f: string, lang?: ClassicalLanguage): void {
  speakClassical(f, lang)
}

export function langLabel(lang: ClassicalLanguage): string {
  return CLASSICAL_LANGUAGE_LABELS[lang]
}

export interface Chip {
  k: string
  v: string
}

export function featureChips(res: ClassicalVerbResolution): Chip[] {
  const chips: Chip[] = []
  const push = (k: string, raw: string | undefined, map: Record<string, string>) => {
    if (raw === undefined) return
    chips.push({ k, v: map[raw] ?? raw })
  }
  if (res.language === 'greek') {
    const g = res.analysis as GreekVerbAnalysis
    push('语气', g.mood, GREEK_MOOD_LABELS)
    push('语态', g.voice, GREEK_VOICE_LABELS)
    push('时态', g.tense, GREEK_TENSE_LABELS)
    push('人称', g.person, GREEK_PERSON_LABELS)
    push('数', g.number, GREEK_NUMBER_LABELS)
    push('性', g.gender, GREEK_GENDER_LABELS)
  } else if (res.language === 'sanskrit') {
    const s = res.analysis as SanskritVerbAnalysis
    push('语气', s.mood, SANSKRIT_MOOD_LABELS)
    push('语态', s.voice, SANSKRIT_VOICE_LABELS)
    push('时态', s.tense, SANSKRIT_TENSE_LABELS)
    push('人称', s.purusha, SANSKRIT_PURUSHA_LABELS)
    push('数', s.number, SANSKRIT_NUMBER_LABELS)
    push('性', s.gender, SANSKRIT_GENDER_LABELS)
  }
  return chips
}
