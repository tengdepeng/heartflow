// template-market 功能闭环：内置模板 data 与视图等价 + 导入/新建/删除持久化（接线前红灯）
import { beforeEach, describe, expect, it } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const h = vi.hoisted(() => ({ kv: {} as Record<string, any> }))
vi.mock('../../../engine/storage/kv', () => ({
  getKV: (k: string, def: unknown) => (k in h.kv ? h.kv[k] : def),
  setKV: (k: string, v: unknown) => { h.kv[k] = v },
}))

import { useTemplateStore } from '../index'

beforeEach(() => {
  setActivePinia(createPinia())
  h.kv = {}
})

describe('template-market 内置模板真源', () => {
  it('内置房间模板含 style/presetScene，应用后行为不退化', () => {
    const s = useTemplateStore()
    const t = s.templates.find(t => t.id === 'room-minimal-study')!
    expect((t.data as any).presetScene).toBe('mountain-cloud')
    expect((t.data as any).style.colors.accent).toBe('#a8967a')
    expect((t.data as any).widgets).toEqual(['timer', 'notes', 'goals'])
  })

  it('新建自定义模板落盘且可删除，内置不可删', () => {
    const s = useTemplateStore()
    const t = s.createTemplate({ name: '我的模板', description: '', type: 'room', tags: [], data: { layout: 'x' } })
    expect(h.kv['hf:templates'].length).toBe(1)
    expect(h.kv['hf:templates'][0].id).toBe(t.id)
    expect(s.removeTemplate('room-minimal-study')).toBe(false)
    expect(s.removeTemplate(t.id)).toBe(true)
    expect(h.kv['hf:templates'].length).toBe(0)
  })

  it('分享格式导入落盘且立即出现在列表，重复 id 幂等', () => {
    const s = useTemplateStore()
    const share = {
      formatVersion: 1 as const,
      id: 'shared-1', name: '导入模板', description: '', author: 'x',
      type: 'room' as const, data: { layout: 'y' }, tags: [], createdAt: '2026-01-01T00:00:00.000Z',
    }
    const t = s.importShareFormat(share)!
    expect(t.id).toBe('shared-1')
    expect(s.roomTemplates.some(x => x.id === 'shared-1')).toBe(true)
    expect(h.kv['hf:templates'].length).toBe(1)
    expect(s.importShareFormat(share)).toBeNull()
  })

  it('搜索按名称/tag 过滤，只影响展示不改持久化', () => {
    const s = useTemplateStore()
    s.setSearch('冥想')
    expect(s.roomTemplates.length).toBe(1)
    expect(s.roomTemplates[0].id).toBe('room-meditation-garden')
    expect(h.kv['hf:templates']).toBeUndefined()
  })
})
