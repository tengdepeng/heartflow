// ============================================================
// 手札模板 · 每日提示确定性轮换（T5-3）纯函数单测
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  JOURNAL_TEMPLATES,
  dailyPromptKey,
  dailyPromptFor,
  dailyPromptScaffold,
  type JournalTemplateId,
} from '../anchor-journal-templates'

describe('每日写作提示 · 确定性轮换', () => {
  it('同一天两次调用结果完全一致（确定性）', () => {
    const key = '2026-11-27'
    expect(dailyPromptKey(key)).toBe(dailyPromptKey(key))
    expect(dailyPromptFor(key).id).toBe(dailyPromptFor(key).id)
    expect(dailyPromptScaffold(key)).toBe(dailyPromptScaffold(key))
  })

  it('返回的模板 id 属于 JOURNAL_TEMPLATES，且本体/scaffold 一致', () => {
    const ids = new Set<string>(JOURNAL_TEMPLATES.map(t => t.id))
    for (const d of ['2026-01-01', '2026-06-15', '2026-11-27', '2027-03-08']) {
      const id: JournalTemplateId = dailyPromptKey(d)
      expect(ids.has(id)).toBe(true)
      const tpl = dailyPromptFor(d)
      expect(tpl.id).toBe(id)
      expect(dailyPromptScaffold(d)).toBe(tpl.scaffold)
    }
  })

  it('跨多日轮换（覆盖多个模板，非恒定一个）', () => {
    const seen = new Set<JournalTemplateId>()
    for (let day = 1; day <= 60; day++) {
      const key = `2026-12-${String(day).padStart(2, '0')}`
      seen.add(dailyPromptKey(key))
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it('跨日不同：相邻两天哈希不同（连续性验证）', () => {
    // 连续 30 天里至少出现一次与前一天不同的模板（证明随日期变化）
    let changed = 0
    let prev = dailyPromptKey('2026-01-01')
    for (let day = 2; day <= 30; day++) {
      const key = `2026-01-${String(day).padStart(2, '0')}`
      const cur = dailyPromptKey(key)
      if (cur !== prev) changed++
      prev = cur
    }
    expect(changed).toBeGreaterThan(0)
  })

  it('「自由书写」模板刻意无脚手架：套用保持空白，不是缺失数据', () => {
    const free = JOURNAL_TEMPLATES.find(t => t.id === 'free')
    expect(free).toBeDefined()
    expect(free!.scaffold).toBe('')
    // 其余模板必须有脚手架，否则「套用」真的什么也填不进去
    for (const t of JOURNAL_TEMPLATES) {
      if (t.id !== 'free') expect(t.scaffold.length, `${t.name} scaffold 不应为空`).toBeGreaterThan(0)
    }
  })

  it('禁 Math.random：对同输入，mock Math.random 不影响结果', () => {
    const key = '2026-11-27'
    const expected = dailyPromptKey(key)
    const orig = Math.random
    Math.random = () => 0.999
    try {
      expect(dailyPromptKey(key)).toBe(expected)
    } finally {
      Math.random = orig
    }
  })
})
