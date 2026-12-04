// ============================================================
// style store · 内置风格包可编辑（弹性条款：默认关 / 覆盖层持久化 / 可恢复默认）
// 验收：STYLE_PACKS 常量零污染；warm-amber 恒在；开关关闭零行为变化；恢复默认回出厂值。
// ============================================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useStyleStore } from './style'
import { STYLE_PACKS } from './style'
import { storage } from '../engine/storage'

const AMBER = 'warm-amber'

describe('内置风格包可编辑（弹性条款）', () => {
  let memoryStorage: Map<string, string>

  beforeEach(() => {
    memoryStorage = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => memoryStorage.get(k) ?? null,
        setItem: (k: string, v: string) => { memoryStorage.set(k, v) },
        removeItem: (k: string) => { memoryStorage.delete(k) },
      },
      configurable: true,
    })
    const styleMap = new Map<string, string>()
    vi.stubGlobal('document', {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => { styleMap.set(k, v) },
          getPropertyValue: (k: string) => styleMap.get(k) ?? '',
          removeProperty: (k: string) => { styleMap.delete(k) },
        },
        setAttribute: vi.fn(), removeAttribute: vi.fn(), getAttribute: vi.fn(() => null),
      },
      body: { style: { background: '' } },
    })
    vi.stubGlobal('window', { matchMedia: vi.fn(() => ({ matches: false })) })
    setActivePinia(createPinia())
    storage.clear()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('开关默认关闭，且初始化后 warm-amber 恒在', () => {
    const store = useStyleStore()
    store.init()
    expect(store.isBuiltinEditEnabled()).toBe(false)
    expect(store.packs.some(p => p.id === AMBER)).toBe(true)
  })

  it('开关关闭时 updateBuiltinPack 被拒绝，出厂名不变', () => {
    const store = useStyleStore()
    store.init()
    const before = store.packs.find(p => p.id === AMBER)!.name
    expect(store.updateBuiltinPack(AMBER, { name: '被改' })).toBe(false)
    expect(store.packs.find(p => p.id === AMBER)!.name).toBe(before)
  })

  it('开关开启后编辑内置包：内存即时更新 + 覆盖层落盘', () => {
    const store = useStyleStore()
    store.init()
    store.setBuiltinEditEnabled(true)
    expect(store.isBuiltinEditEnabled()).toBe(true)
    expect(store.updateBuiltinPack(AMBER, { name: '我的琥珀', colors: { accent: '#ff0000' } })).toBe(true)
    const pack = store.packs.find(p => p.id === AMBER)!
    expect(pack.name).toBe('我的琥珀')
    expect(pack.theme.colors.accent).toBe('#ff0000')
    // 其他颜色键保留出厂值
    expect(pack.theme.colors.bgPrimary).toBe(STYLE_PACKS.find(p => p.id === AMBER)!.theme.colors.bgPrimary)
    expect(store.hasPackOverride(AMBER)).toBe(true)
  })

  it('刷新后 init 从 KV 恢复覆盖，warm-amber 仍存在', () => {
    const s1 = useStyleStore()
    s1.init()
    s1.setBuiltinEditEnabled(true)
    s1.updateBuiltinPack(AMBER, { name: '持久化琥珀' })

    setActivePinia(createPinia())
    const s2 = useStyleStore()
    s2.init()
    expect(s2.packs.find(p => p.id === AMBER)!.name).toBe('持久化琥珀')
    expect(s2.isBuiltinEditEnabled()).toBe(true)
  })

  it('恢复默认：删除覆盖项并还原出厂名', () => {
    const store = useStyleStore()
    store.init()
    const factoryName = store.packs.find(p => p.id === AMBER)!.name
    store.setBuiltinEditEnabled(true)
    store.updateBuiltinPack(AMBER, { name: '临时名' })
    expect(store.resetBuiltinPack(AMBER)).toBe(true)
    expect(store.packs.find(p => p.id === AMBER)!.name).toBe(factoryName)
    expect(store.hasPackOverride(AMBER)).toBe(false)
  })

  it('STYLE_PACKS 常量零污染：编辑后出厂定义不变', () => {
    const store = useStyleStore()
    store.init()
    const factoryAccent = STYLE_PACKS.find(p => p.id === AMBER)!.theme.colors.accent
    store.setBuiltinEditEnabled(true)
    store.updateBuiltinPack(AMBER, { colors: { accent: '#00ff00' } })
    expect(STYLE_PACKS.find(p => p.id === AMBER)!.theme.colors.accent).toBe(factoryAccent)
  })

  it('覆盖层只接受已知颜色键，非法结构被忽略', () => {
    const store = useStyleStore()
    store.init()
    store.setBuiltinEditEnabled(true)
    store.updateBuiltinPack(AMBER, {
      colors: { accent: '#123456' },
      breathingSpeed: 2.2,
    } as any)
    const pack = store.packs.find(p => p.id === AMBER)!
    expect(pack.theme.colors.accent).toBe('#123456')
    expect(pack.animations.breathingSpeed).toBe(2.2)
    expect(Object.keys(pack.theme.colors).length).toBe(Object.keys(STYLE_PACKS[0].theme.colors).length)
  })
})
