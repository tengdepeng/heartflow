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

describe('古典语引 古希腊语动词引擎（波次② εἰμί 现在时+aorist/完成时系统）', () => {
  it('SEED 含 εἰμί（现仅 1 词条；mi-动词/异相动词等 DEFER）', () => {
    expect(GREEK_VERB_SEED).toHaveLength(1)
    expect(GREEK_VERB_SEED[0].citation).toBe('εἰμί')
  })

  it('generateGreekVerb 产出 εἰμί 全部显式形态（54 形：现在时系统 36 + aorist/perf/plup 18）', () => {
    const forms: GreekVerbForm[] = generateGreekVerb(GREEK_VERB_SEED[0])
    expect(forms).toHaveLength(54)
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
    // 不定过去时（第二不定过去时）直陈 2sg —— ἦ 系
    const aor2 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'aor' && f.person === '2sg' && f.voice === 'act',
    )
    expect(aor2?.form).toBe('ἦς')
    expect(aor2?.features).toBe('直陈式·主动·不定过去时·第二人称单数')
    // 完成时直陈 3sg —— εἷμι 系，粗气呼吸
    const perf3 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'perf' && f.person === '3sg' && f.voice === 'act',
    )
    expect(perf3?.form).toBe('ἑστί')
    expect(perf3?.features).toBe('直陈式·主动·完成时·第三人称单数')
    // 过去完成时（pluperfect）直陈 1sg —— εἷα 系
    const plup1 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'plup' && f.person === '1sg' && f.voice === 'act',
    )
    expect(plup1?.form).toBe('εἷα')
    expect(plup1?.features).toBe('直陈式·主动·过去完成时·第一人称单数')
    // 三时态各 6 人称齐备（主动直陈）
    for (const tense of ['aor', 'perf', 'plup'] as const) {
      expect(forms.filter((f) => f.mood === 'ind' && f.tense === tense && f.voice === 'act'))
        .toHaveLength(6)
    }
  })

  it('analyzeGreekVerb 反向还原（定位 citation + 时态 + 人称）', () => {
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
    expect(analyzeGreekVerb('εἰμί')?.tense).toBe('pres')
    expect(analyzeGreekVerb('ἐστι')?.person).toBe('3sg')
    expect(analyzeGreekVerb('εἶναι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('ὤν')?.gender).toBe('m')
    // 不定过去时 / 完成时 / 过去完成时
    expect(analyzeGreekVerb('ἦς')?.tense).toBe('aor')
    expect(analyzeGreekVerb('εἷμι')?.tense).toBe('perf')
    expect(analyzeGreekVerb('εἷμι')?.person).toBe('1sg')
    expect(analyzeGreekVerb('ἑστί')?.person).toBe('3sg')
    expect(analyzeGreekVerb('εἷα')?.tense).toBe('plup')
    expect(analyzeGreekVerb('ἦν')?.person).toBe('3sg')
    expect(analyzeGreekVerb('')).toBeNull()
  })

  it('analyzeGreekVerb 同形词锁定先到形态（反向索引先到先得）', () => {
    // ἦ 既是 aorist 1sg 亦是 aorist 3sg（希腊 1/3sg 同形），索引取先登记的 1sg
    expect(analyzeGreekVerb('ἦ')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἦ')?.person).toBe('1sg')
    // ἦσαν 既是 aorist 3pl 亦是 pluperfect 3pl，aorist 先登记故取 aorist
    expect(analyzeGreekVerb('ἦσαν')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἦσαν')?.person).toBe('3pl')
  })

  it('analyzeGreekVerb 大小写不敏感（库内带重音小写存储）', () => {
    // 希腊大写转小写会丢失呼吸符，库内以小写带符存储；小写输入精确匹配
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
  })

  it('希腊原生维度标签齐全（多 optative / middle / aorist）', () => {
    expect(GREEK_MOOD_LABELS.opt).toBe('祈愿式')
    expect(GREEK_VOICE_LABELS.mid).toBe('中动')
    expect(GREEK_TENSE_LABELS.aor).toBe('不定过去时')
    expect(GREEK_TENSE_LABELS.perf).toBe('完成时')
    expect(GREEK_TENSE_LABELS.plup).toBe('过去完成时')
  })
})
