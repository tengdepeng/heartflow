import { beforeEach, describe, expect, it, vi } from 'vitest'

const kv = vi.hoisted(() => ({ store: {} as Record<string, unknown> }))

vi.mock('../../../engine/storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => (kv.store[key] === undefined ? def : kv.store[key] as T),
  setKV: (key: string, value: unknown) => { kv.store[key] = value },
}))

describe('v21.3 文学名双轨映射', () => {
  beforeEach(() => {
    for (const key of Object.keys(kv.store)) delete kv.store[key]
  })

  it('覆盖 v21.3 的 50 条弹性条款 + 3 条官方预置', async () => {
    const { LITERARY_TITLES } = await import('../literary-titles')
    expect(Object.keys(LITERARY_TITLES)).toHaveLength(53)
  })

  it('保留历史漂移样例的文学名', async () => {
    const { literaryTitleOf } = await import('../literary-titles')
    expect(literaryTitleOf('elastic-faceless')).toBe('无脸人陪伴')
    expect(literaryTitleOf('elastic-silence')).toBe('称呼的自由')
    expect(literaryTitleOf('elastic-rhythm')).toBe('不比昨天')
    expect(literaryTitleOf('elastic-daily-trace')).toBe('不必结果的权利')
    expect(literaryTitleOf('unknown-rule')).toBeUndefined()
  })

  it('展示开关默认关且可持久化', async () => {
    const m = await import('../literary-titles')
    expect(m.areLiteraryTitlesVisible()).toBe(false)
    m.setLiteraryTitlesVisible(true)
    expect(m.areLiteraryTitlesVisible()).toBe(true)
    expect(kv.store[m.LITERARY_TITLES_KEY]).toBe(true)
  })

  it('默认规则带 literaryTitle 且不改 title', async () => {
    const { DEFAULT_ELASTIC_RULES } = await import('../../../stores/constitution')
    const rule = DEFAULT_ELASTIC_RULES.find(r => r.id === 'elastic-faceless')
    expect(rule?.title).toBe('中性呈现')
    expect(rule?.literaryTitle).toBe('无脸人陪伴')
    expect(DEFAULT_ELASTIC_RULES.every(r => typeof r.literaryTitle === 'string' && r.literaryTitle.length > 0)).toBe(true)
  })

  it('映射唯一且默认条款有映射时严格一致；3 条后增默认条款明确回退标题', async () => {
    const { DEFAULT_ELASTIC_RULES } = await import('../../../stores/constitution')
    const { LITERARY_TITLES } = await import('../literary-titles')
    const elastic = DEFAULT_ELASTIC_RULES.filter(r => r.id.startsWith('elastic-'))
    expect(elastic.length).toBeGreaterThanOrEqual(50)
    expect(elastic.filter(r => LITERARY_TITLES[r.id]).every(r => LITERARY_TITLES[r.id] === r.literaryTitle)).toBe(true)
    // 后增默认条款没有 v21.3 文学名来源，禁止编造，保留标题回退
    const fallbackIds = ['elastic-almanac-neutral', 'elastic-solar-time', 'elastic-four-diagnosis-hint']
    expect(fallbackIds.every(id => !LITERARY_TITLES[id])).toBe(true)
    const titles = Object.values(LITERARY_TITLES)
    expect(new Set(titles).size).toBe(titles.length)
  })
})
