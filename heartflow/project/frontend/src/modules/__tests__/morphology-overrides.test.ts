// ============================================================
// 规则录入覆盖层单测（Phase C）
// 验证：增/删/按 form 精确匹配（大小写不敏感）/按 hint 过滤/字段映射。
// 纪律红线：覆盖层只追加，不改写 canonical SEED（引擎静态数据只读）。
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import {
  getOverrides,
  addOverride,
  removeOverride,
  matchOverrides,
  overrideToResolution,
  type MorphOverrideEntry,
} from '../morphology-overrides'
import type { GreekVerbAnalysis } from '../morphology-greek'
import type { SanskritVerbAnalysis } from '../morphology-sanskrit'

const greekDraft = {
  form: 'myform',
  language: 'greek' as const,
  citation: 'εἰμί',
  lemma: 'εἶναι',
  mood: 'ind',
  voice: 'act',
  tense: 'pres',
  person: '3sg',
  number: 'sg',
  gender: 'm',
}

beforeEach(async () => {
  // Flush pending debounced writes into the old storage before clearing it.
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  localStorage.clear()
  core.invalidateCache()
})

describe('规则录入覆盖层', () => {
  it('初始为空数组', () => {
    expect(getOverrides()).toEqual([])
  })

  it('addOverride 写入并可读取', () => {
    addOverride(greekDraft)
    const list = getOverrides()
    expect(list).toHaveLength(1)
    expect(list[0].form).toBe('myform')
    expect(list[0].citation).toBe('εἰμί')
  })

  it('removeOverride 按 id 删除', () => {
    const a = addOverride(greekDraft)
    addOverride({ ...greekDraft, form: 'other' })
    removeOverride(a.id)
    const list = getOverrides()
    expect(list).toHaveLength(1)
    expect(list[0].form).toBe('other')
  })

  it('matchOverrides 精确匹配且大小写不敏感', () => {
    addOverride(greekDraft)
    expect(matchOverrides('myform')).toHaveLength(1)
    expect(matchOverrides('MYFORM')).toHaveLength(1)
    expect(matchOverrides('myformx')).toHaveLength(0)
    expect(matchOverrides('')).toHaveLength(0)
  })

  it('matchOverrides 按 hint 过滤语言', () => {
    addOverride(greekDraft)
    addOverride({ ...greekDraft, form: 'skform', language: 'sanskrit' })
    expect(matchOverrides('myform', 'greek')).toHaveLength(1)
    expect(matchOverrides('myform', 'sanskrit')).toHaveLength(0)
    expect(matchOverrides('skform', 'sanskrit')).toHaveLength(1)
  })

  it('overrideToResolution（希腊）字段映射：person/number/gender 与 lemma', () => {
    const entry = addOverride(greekDraft)
    const res = overrideToResolution(entry)
    expect(res.language).toBe('greek')
    expect(res.citation).toBe('εἰμί')
    expect(res.lemma).toBe('εἶναι')
    const g = res.analysis as GreekVerbAnalysis
    expect(g.person).toBe('3sg')
    expect(g.number).toBe('sg')
    expect(g.gender).toBe('m')
    expect(res.label).toContain('ind')
  })

  it('overrideToResolution（梵语）字段映射：root 取 lemma、purusha 由 person 承载', () => {
    const entry: MorphOverrideEntry = addOverride({
      form: 'skform',
      language: 'sanskrit',
      citation: 'as',
      lemma: 'as',
      mood: 'ind',
      voice: 'para',
      tense: 'pres',
      person: '3',
      number: 'sg',
    })
    const res = overrideToResolution(entry)
    expect(res.language).toBe('sanskrit')
    const s = res.analysis as SanskritVerbAnalysis
    expect(s.root).toBe('as')
    expect(s.purusha).toBe('3')
    expect(s.number).toBe('sg')
  })
})
