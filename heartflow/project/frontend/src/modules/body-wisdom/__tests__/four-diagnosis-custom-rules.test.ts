// ============================================================
// T1-9：自定义辨证规则（独立 KV / 默认关 / 只输出倾向）
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  buildDifferentiationContext,
  deriveCustomHints,
  loadCustomRules,
  addCustomRule,
  removeCustomRule,
  setCustomRulesEnabled,
  updateCustomRule,
} from '../four-diagnosis'
import type { FourDiagnosisRecord } from '../four-diagnosis'

function ctx() {
  const record: FourDiagnosisRecord = {
    id: 'fd_1',
    category: 'inspection',
    recordedAt: '2026-12-03T09:00:00.000Z',
    inspection: { tongueCoating: 'yellow-greasy', complexion: 'sallow' },
    note: '舌苔黄腻',
  }
  return buildDifferentiationContext([record], null, [])
}

beforeEach(() => {
  clearAll()
})

describe('四诊自定义辨证规则', () => {
  it('默认关闭且无规则，推导恒空', () => {
    const store = loadCustomRules()
    expect(store.enabled).toBe(false)
    expect(store.rules).toEqual([])
    expect(deriveCustomHints(ctx(), store)).toEqual([])
  })

  it('总开关关闭时即使有启用规则也不提示；开启后按条件命中输出倾向与证据', () => {
    const rule = addCustomRule({
      tendency: '湿热',
      enabled: true,
      weight: 3,
      conditions: [{ field: 'tongueCoating', operator: 'equals', value: '黄腻' }],
    })
    expect(rule).not.toBeNull()
    expect(loadCustomRules().rules[0].tendency).toBe('湿热倾向')

    expect(deriveCustomHints(ctx(), loadCustomRules())).toEqual([])
    setCustomRulesEnabled(true)
    const hints = deriveCustomHints(ctx(), loadCustomRules())
    expect(hints).toHaveLength(1)
    expect(hints[0].tendency).toBe('湿热倾向')
    expect(hints[0].confidence).toBe('high')
    expect(hints[0].evidence[0]).toMatchObject({ field: 'tongueCoating', value: '黄腻' })
  })

  it('条件全命中才算：包含匹配可命中备注，等值不匹配则无提示', () => {
    addCustomRule({
      tendency: '需留意',
      enabled: true,
      weight: 1,
      conditions: [
        { field: 'note', operator: 'contains', value: '黄腻' },
        { field: 'complexion', operator: 'equals', value: '红润' },
      ],
    })
    setCustomRulesEnabled(true)
    expect(deriveCustomHints(ctx(), loadCustomRules())).toEqual([])

    updateCustomRule(loadCustomRules().rules[0].id, {
      conditions: [{ field: 'note', operator: 'contains', value: '黄腻' }],
    })
    const hints = deriveCustomHints(ctx(), loadCustomRules())
    expect(hints).toHaveLength(1)
    expect(hints[0].confidence).toBe('low')
  })

  it('单条规则可禁用/删除，删除后不再参与推导', () => {
    const rule = addCustomRule({
      tendency: '气虚',
      enabled: true,
      weight: 2,
      conditions: [{ field: 'complexion', operator: 'equals', value: '萎黄' }],
    })!
    setCustomRulesEnabled(true)
    expect(deriveCustomHints(ctx(), loadCustomRules())).toHaveLength(1)

    updateCustomRule(rule.id, { enabled: false })
    expect(deriveCustomHints(ctx(), loadCustomRules())).toEqual([])
    updateCustomRule(rule.id, { enabled: true })
    expect(removeCustomRule(rule.id)).toBe(true)
    expect(loadCustomRules().rules).toEqual([])
  })
})
