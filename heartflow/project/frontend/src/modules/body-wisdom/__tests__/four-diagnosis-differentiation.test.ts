// ============================================================
// 辨证规则引擎单测：证据→倾向、证据来源、无诊断/剂量词
// ============================================================

import { describe, expect, it } from 'vitest'
import { deriveHints, buildDifferentiationContext, evidenceSourceLabel } from '../four-diagnosis'
import type { DifferentiationContext, FourDiagnosisRecord } from '../four-diagnosis'
import type { ConstitutionAnalysis } from '../types'

function record(category: FourDiagnosisRecord['category'], fields: Partial<FourDiagnosisRecord>): FourDiagnosisRecord {
  return {
    id: `r_${category}`,
    category,
    recordedAt: '2026-12-03T00:00:00.000Z',
    ...fields,
  }
}

function constitution(type: ConstitutionAnalysis['type']): ConstitutionAnalysis {
  return {
    type,
    label: '',
    scores: {
      balanced: 0.1, 'qi-deficiency': 0.1, 'yang-deficiency': 0.1, 'yin-deficiency': 0.1,
      'phlegm-dampness': 0.1, 'damp-heat': 0.1, 'blood-stasis': 0.1, 'qi-stagnation': 0.1, allergic: 0.1,
      [type]: 0.9,
    },
    characteristics: [],
    recommendations: [],
    analyzedAt: '2026-12-03T00:00:00.000Z',
  }
}

function ctx(records: FourDiagnosisRecord[], c: ConstitutionAnalysis | null = null): DifferentiationContext {
  return buildDifferentiationContext(records, c, [])
}

describe('辨证规则 · 证据→倾向', () => {
  it('舌苔厚腻 → 湿热倾向，附望诊证据', () => {
    const hints = deriveHints(ctx([record('inspection', { inspection: { tongueCoating: 'thick-greasy' } })]))
    const hit = hints.find(h => h.id === 'rule-damp-heat')
    expect(hit).toBeDefined()
    expect(hit!.tendency).toBe('湿热倾向')
    expect(hit!.evidence[0]).toMatchObject({ source: 'inspection', field: 'tongueCoating', value: '厚腻' })
    expect(hit!.evidence[0].label).toContain('望诊')
  })

  it('舌质紫暗 → 血瘀倾向', () => {
    const hints = deriveHints(ctx([record('inspection', { inspection: { tongueBody: 'purple-dark' } })]))
    expect(hints.some(h => h.tendency === '血瘀倾向')).toBe(true)
  })

  it('畏寒 + 手足不温 → 阳虚倾向（两条证据）', () => {
    const hints = deriveHints(ctx([
      record('inquiry', { inquiry: { tenQuestions: { coldHeat: '平素畏寒喜暖' } } }),
      record('palpation', { palpation: { limbs: '手足不温' } }),
    ]))
    const hit = hints.find(h => h.id === 'rule-yang-deficiency')
    expect(hit).toBeDefined()
    expect(hit!.evidence).toHaveLength(2)
    expect(hit!.confidence).toBe('medium')
  })

  it('脉弦 → 气郁倾向', () => {
    const hints = deriveHints(ctx([record('palpation', { palpation: { pulseSigns: ['wiry'] } })]))
    expect(hints.some(h => h.id === 'rule-qi-stagnation' && h.tendency === '气郁倾向')).toBe(true)
  })

  it('面色萎黄 + 气短 → 气虚倾向', () => {
    const hints = deriveHints(ctx([
      record('inspection', { inspection: { complexion: 'sallow' } }),
      record('inquiry', { inquiry: { chiefComplaint: '动则气短乏力' } }),
    ]))
    expect(hints.some(h => h.tendency === '气虚倾向')).toBe(true)
  })

  it('复用体质画像最高项 → 体质倾向（无诊断名词）', () => {
    const hints = deriveHints(ctx([], constitution('damp-heat')))
    const hit = hints.find(h => h.id === 'rule-constitution-tendency')
    expect(hit).toBeDefined()
    expect(hit!.tendency).toBe('湿热质倾向')
    expect(hit!.evidence[0]).toMatchObject({ source: 'constitution', field: 'type' })
  })

  it('无证据时零提示', () => {
    expect(deriveHints(ctx([]))).toEqual([])
  })

  it('所有倾向与证据都不含诊断结论词或用药剂量', () => {
    const hints = deriveHints(ctx([
      record('inspection', { inspection: { tongueCoating: 'yellow-greasy', tongueBody: 'purple-dark', complexion: 'sallow' } }),
      record('inquiry', { inquiry: { chiefComplaint: '气短', tenQuestions: { coldHeat: '畏寒' } } }),
      record('palpation', { palpation: { pulseSigns: ['wiry'], limbs: '手足凉' } }),
    ], constitution('phlegm-dampness')))
    expect(hints.length).toBeGreaterThan(0)
    const text = hints.map(h => `${h.tendency} ${h.evidence.map(e => `${e.label}${e.value}`).join(' ')}`).join(' ')
    for (const forbidden of ['诊断', '治疗', '处方', '毫克', '克', '剂量', '服用']) {
      expect(text).not.toContain(forbidden)
    }
  })

  it('证据来源中文标签覆盖四诊与体质、经络', () => {
    expect(evidenceSourceLabel('inspection')).toBe('望诊')
    expect(evidenceSourceLabel('auscultation')).toBe('闻诊')
    expect(evidenceSourceLabel('inquiry')).toBe('问诊')
    expect(evidenceSourceLabel('palpation')).toBe('切诊')
    expect(evidenceSourceLabel('constitution')).toBe('体质')
    expect(evidenceSourceLabel('meridian')).toBe('经络')
  })
})
