// ============================================================
// emotion 模块入口测试
// ============================================================
import { describe, expect, it, vi } from 'vitest'
import { INTENSITY_LEVELS, DEFAULT_INTENSITY, normalizeIntensity } from '../types'

function createMockStorage() {
  let store: Record<string, string> = {}
  return {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v },
    removeItem: (k: string) => { delete store[k] },
    clear: () => { store = {} },
  }
}

async function fresh() {
  // Flush pending debounced writes before swapping storage, then reset the
  // module graph: useEmotionGarden holds module-level refs that leak across cases.
  const prior = await import('../../../engine/storage/core')
  await prior.flushStorage()
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  const freshCore = await import('../../../engine/storage/core')
  freshCore.invalidateCache()
  const mod = await import('../index')
  const api = mod.useEmotionGarden()
  api.load()
  return api
}

describe('emotion 模块', () => {

  it('add 添加情绪后 records.value 返回包含该记录', async () => {
    const e = await fresh()
    e.add('happy', '今天很开心')
    const all = e.records.value
    expect(all).toHaveLength(1)
    expect(all[0].type).toBe('happy')
  })

  it('add 多条记录', async () => {
    const e = await fresh()
    e.add('happy', '开心')
    e.add('calm', '平静')
    expect(e.records.value).toHaveLength(2)
  })

  it('update 更新情绪备注', async () => {
    const e = await fresh()
    e.add('sad', '不太开心')
    const record = e.records.value[0]
    e.update(record.id, { note: '好多了' })
    expect(e.records.value[0].note).toBe('好多了')
  })

  it('remove 删除情绪记录', async () => {
    const e = await fresh()
    e.add('happy', 'test')
    const record = e.records.value[0]
    e.remove(record.id)
    expect(e.records.value).toHaveLength(0)
  })

  it('records.value 返回空数组当无数据', async () => {
    const e = await fresh()
    expect(e.records.value).toEqual([])
  })

  it('add 不带天气时 weather 为 undefined（情绪前置、天气可选）', async () => {
    const e = await fresh()
    e.add('happy', '今天很开心')
    expect(e.records.value[0].weather).toBeUndefined()
  })

  it('add 带天气时持久化 weather 第二轴', async () => {
    const e = await fresh()
    e.add('calm', '安静的午后', 'sunny')
    const rec = e.records.value[0]
    expect(rec.type).toBe('calm')
    expect(rec.weather).toBe('sunny')
  })

  it('add 仅天气无文字时仍创建记录', async () => {
    const e = await fresh()
    e.add('sad', '', 'rainy')
    expect(e.records.value).toHaveLength(1)
    expect(e.records.value[0].weather).toBe('rainy')
    expect(e.records.value[0].note).toBe('')
  })

  it('update 可补充天气第二轴', async () => {
    const e = await fresh()
    e.add('angry', '烦')
    const id = e.records.value[0].id
    e.update(id, { weather: 'windy' })
    expect(e.records.value[0].weather).toBe('windy')
    expect(e.records.value[0].note).toBe('烦')
  })
})

// ============================================================
// 情绪强度（INCR-550）
// ============================================================
describe('emotion 强度（INCR-550）', () => {
  it('normalizeIntensity 合法值原样返回', () => {
    expect(normalizeIntensity(1)).toBe(1)
    expect(normalizeIntensity(3)).toBe(3)
    expect(normalizeIntensity(5)).toBe(5)
  })

  it('normalizeIntensity 越界夹取到 1-5', () => {
    expect(normalizeIntensity(0)).toBe(1)
    expect(normalizeIntensity(-4)).toBe(1)
    expect(normalizeIntensity(9)).toBe(5)
  })

  it('normalizeIntensity 空值回落缺省中性档', () => {
    expect(normalizeIntensity(undefined)).toBe(DEFAULT_INTENSITY)
    expect(normalizeIntensity(null)).toBe(DEFAULT_INTENSITY)
    expect(normalizeIntensity('')).toBe(DEFAULT_INTENSITY)
    expect(normalizeIntensity('abc')).toBe(DEFAULT_INTENSITY)
    expect(normalizeIntensity(NaN)).toBe(DEFAULT_INTENSITY)
  })

  it('normalizeIntensity 小数四舍五入', () => {
    expect(normalizeIntensity(2.4)).toBe(2)
    expect(normalizeIntensity(2.6)).toBe(3)
  })

  it('INTENSITY_LEVELS 覆盖 1-5，缺省为中性档', () => {
    expect(INTENSITY_LEVELS.map(l => l.value)).toEqual([1, 2, 3, 4, 5])
    expect(DEFAULT_INTENSITY).toBe(3)
    expect(INTENSITY_LEVELS.find(l => l.value === DEFAULT_INTENSITY)?.label).toBe('中等')
  })

  it('add 带强度时持久化 intensity', async () => {
    const e = await fresh()
    e.add('happy', '开心', undefined, 5)
    expect(e.records.value[0].intensity).toBe(5)
  })

  it('add 不带强度时 intensity 为 undefined（旧记录兼容）', async () => {
    const e = await fresh()
    e.add('happy', '开心')
    expect(e.records.value[0].intensity).toBeUndefined()
  })

  it('add 强度越界被归一化', async () => {
    const e = await fresh()
    e.add('sad', '', undefined, 9)
    expect(e.records.value[0].intensity).toBe(5)
  })

  it('update 可修改强度并归一化', async () => {
    const e = await fresh()
    e.add('calm', '平静', undefined, 2)
    const id = e.records.value[0].id
    e.update(id, { intensity: 4 })
    expect(e.records.value[0].intensity).toBe(4)
    e.update(id, { intensity: 0 })
    expect(e.records.value[0].intensity).toBe(1)
  })

  it('update 不传强度时不改动已有强度', async () => {
    const e = await fresh()
    e.add('calm', '平静', undefined, 4)
    const id = e.records.value[0].id
    e.update(id, { note: '换了备注' })
    expect(e.records.value[0].intensity).toBe(4)
  })
})