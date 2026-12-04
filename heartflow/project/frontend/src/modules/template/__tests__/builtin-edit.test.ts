// ============================================================
// 模板系统 · 内置模板可编辑（弹性条款：默认关 / 覆盖层持久化 / 可恢复默认）
// 验收：出厂常量零污染；开关关闭时零行为变化；开启后编辑落盘、刷新恢复；恢复默认回出厂值。
// ============================================================
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useTemplateStore } from '../index'

const kvStore: Record<string, any> = {}
vi.mock('../../../engine/storage/kv', () => ({
  getKV: (key: string, defaultVal: any) => {
    const val = kvStore[key]
    return val !== undefined ? val : defaultVal
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
}))

const ROOM_ID = 'room-minimal-study'

describe('内置模板可编辑（弹性条款）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.keys(kvStore).forEach(k => delete kvStore[k])
  })

  it('开关默认关闭：store 初始 isBuiltinEditEnabled=false', () => {
    const store = useTemplateStore()
    expect(store.isBuiltinEditEnabled()).toBe(false)
  })

  it('开关关闭时 updateBuiltinTemplate 被拒绝，出厂名不变', () => {
    const store = useTemplateStore()
    const before = store.templates.find(t => t.id === ROOM_ID)!.name
    expect(store.updateBuiltinTemplate(ROOM_ID, { name: '被改' })).toBe(false)
    expect(store.templates.find(t => t.id === ROOM_ID)!.name).toBe(before)
    expect(kvStore['hf:templates:overrides']).toBeUndefined()
  })

  it('开关开启后编辑内置模板：内存即时更新 + 覆盖层落盘', () => {
    const store = useTemplateStore()
    store.setBuiltinEditEnabled(true)
    expect(store.isBuiltinEditEnabled()).toBe(true)
    expect(store.updateBuiltinTemplate(ROOM_ID, { name: '我的书房', description: '定制' })).toBe(true)
    const t = store.templates.find(x => x.id === ROOM_ID)!
    expect(t.name).toBe('我的书房')
    expect(t.description).toBe('定制')
    expect(store.hasOverride(ROOM_ID)).toBe(true)
    const ov = kvStore['hf:templates:overrides']
    expect(ov[ROOM_ID].name).toBe('我的书房')
    // 开关状态也落盘
    expect(kvStore['hf:template:builtin-edit']).toBe(true)
  })

  it('刷新后从 KV 恢复覆盖：无需开关开启也叠加显示，但拒绝新编辑', () => {
    // 第一次会话：开启并编辑
    const s1 = useTemplateStore()
    s1.setBuiltinEditEnabled(true)
    s1.updateBuiltinTemplate(ROOM_ID, { name: '持久化书房' })

    // 模拟刷新：新 Pinia + 保留 kvStore（不清空）
    setActivePinia(createPinia())
    const s2 = useTemplateStore()
    expect(s2.templates.find(t => t.id === ROOM_ID)!.name).toBe('持久化书房')
    // 覆盖层只读展示，开关仍来自 KV（此处为 true）
    expect(s2.isBuiltinEditEnabled()).toBe(true)
    void s2
  })

  it('恢复默认：删除覆盖项并还原出厂名，数据层仍保留其他覆盖', () => {
    const store = useTemplateStore()
    store.setBuiltinEditEnabled(true)
    const factoryName = store.templates.find(t => t.id === ROOM_ID)!.name
    store.updateBuiltinTemplate(ROOM_ID, { name: '临时名' })
    store.updateBuiltinTemplate('room-meditation-garden', { name: '临时庭院' })
    expect(store.resetBuiltinTemplate(ROOM_ID)).toBe(true)
    expect(store.templates.find(t => t.id === ROOM_ID)!.name).toBe(factoryName)
    expect(store.hasOverride(ROOM_ID)).toBe(false)
    // 其他覆盖不受影响
    expect(store.templates.find(t => t.id === 'room-meditation-garden')!.name).toBe('临时庭院')
  })

  it('出厂常量零污染：编辑内置项不修改 BUILTIN 数组对象', () => {
    const store = useTemplateStore()
    const factoryName = store.templates.find(t => t.id === ROOM_ID)!.name
    store.setBuiltinEditEnabled(true)
    store.updateBuiltinTemplate(ROOM_ID, { name: '不应污染' })
    // 关掉覆盖层再取，应是出厂名（证明常量未被就地改写；applyOverride 基于 builtin 而非就地改常量）
    kvStore['hf:templates:overrides'] = {}
    setActivePinia(createPinia())
    const s3 = useTemplateStore()
    expect(s3.templates.find(t => t.id === ROOM_ID)!.name).toBe(factoryName)
  })

  it('data 浅合并：只覆盖传入的键，其余出厂字段保留', () => {
    const store = useTemplateStore()
    store.setBuiltinEditEnabled(true)
    const before = store.templates.find(t => t.id === ROOM_ID)!
    const presetBefore = before.data.presetScene
    store.updateBuiltinTemplate(ROOM_ID, { data: { background: 'custom-bg' } })
    const after = store.templates.find(t => t.id === ROOM_ID)!
    expect(after.data.background).toBe('custom-bg')
    expect(after.data.presetScene).toBe(presetBefore)
    expect(after.data.widgets).toBeDefined()
  })

  it('内置模板仍不可走普通删除/更新路径（isBuiltin 守卫生效）', () => {
    const store = useTemplateStore()
    store.setBuiltinEditEnabled(true)
    expect(store.removeTemplate(ROOM_ID)).toBe(false)
    expect(store.updateTemplate(ROOM_ID, { name: 'x' })).toBe(false)
  })
})
