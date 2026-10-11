import { describe, it, expect } from 'vitest'
import {
  generateGreekVerb,
  analyzeGreekVerb,
  GREEK_VERB_SEED,
  GREEK_MOOD_LABELS,
  GREEK_VOICE_LABELS,
  GREEK_TENSE_LABELS,
  type GreekVerbParadigm,
} from '../morphology-greek'

describe('古典语引 古希腊语动词引擎（波次②脚手架）', () => {
  it('SEED 暂为空（权威词形数据留待后续子切片填充）', () => {
    expect(GREEK_VERB_SEED).toHaveLength(0)
  })

  it('generateGreekVerb 在空 SEED 下返回 []（骨架，填数据后即产出真实词形）', () => {
    const p: GreekVerbParadigm = { citation: 'εἰμί', lemma: 'εἶναι' }
    expect(generateGreekVerb(p)).toEqual([])
  })

  it('analyzeGreekVerb 在空 SEED 下返回 null（接 εἰμί 等数据后生效）', () => {
    expect(analyzeGreekVerb('εἰμί')).toBeNull()
    expect(analyzeGreekVerb('')).toBeNull()
  })

  it('希腊原生维度标签齐全（多 optative / middle / aorist）', () => {
    expect(GREEK_MOOD_LABELS.opt).toBe('祈愿式')
    expect(GREEK_VOICE_LABELS.mid).toBe('中动')
    expect(GREEK_TENSE_LABELS.aor).toBe('不定过去时')
  })
})
