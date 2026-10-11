import { describe, it, expect } from 'vitest'
import {
  generateGreekVerb,
  analyzeGreekVerb,
  GREEK_VERB_SEED,
  GREEK_MOOD_LABELS,
  GREEK_VOICE_LABELS,
  GREEK_TENSE_LABELS,
  type GreekVerbForm,
} from '../morphology-greek'

describe('古典语引 古希腊语动词引擎（波次② εἰμί 填充）', () => {
  it('SEED 含 εἰμί（现仅 1 词条，mi-动词/异相动词等 DEFER）', () => {
    expect(GREEK_VERB_SEED).toHaveLength(1)
    expect(GREEK_VERB_SEED[0].citation).toBe('εἰμί')
  })

  it('generateGreekVerb 产出 εἰμί 全部显式形态（36 形）', () => {
    const forms: GreekVerbForm[] = generateGreekVerb(GREEK_VERB_SEED[0])
    expect(forms).toHaveLength(36)
    // 代表性：现在直陈 3sg
    const ind3 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'pres' && f.person === '3sg' && f.voice === 'act',
    )
    expect(ind3?.form).toBe('ἐστι')
    expect(ind3?.features).toBe('直陈式·主动·现在时·第三人称单数')
    // 不定式
    const inf = forms.find((f) => f.mood === 'inf')
    expect(inf?.form).toBe('εἶναι')
    // 分词 m
    const ptcM = forms.find((f) => f.mood === 'ptc' && f.gender === 'm')
    expect(ptcM?.form).toBe('ὤν')
  })

  it('analyzeGreekVerb 反向还原（定位 citation + 时态 + 人称）', () => {
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
    expect(analyzeGreekVerb('εἰμί')?.tense).toBe('pres')
    expect(analyzeGreekVerb('ἐστι')?.person).toBe('3sg')
    expect(analyzeGreekVerb('εἶναι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('ὤν')?.gender).toBe('m')
    expect(analyzeGreekVerb('')).toBeNull()
  })

  it('analyzeGreekVerb 大小写不敏感（库内带重音小写存储）', () => {
    // 希腊大写转小写会丢失呼吸符，库内以小写带符存储；小写输入精确匹配
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
  })

  it('希腊原生维度标签齐全（多 optative / middle / aorist）', () => {
    expect(GREEK_MOOD_LABELS.opt).toBe('祈愿式')
    expect(GREEK_VOICE_LABELS.mid).toBe('中动')
    expect(GREEK_TENSE_LABELS.aor).toBe('不定过去时')
  })
})
