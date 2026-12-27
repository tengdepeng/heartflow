// ============================================================
// style store · 风格包管理测试
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useStyleStore } from './style'
import { storage } from '../engine/storage'

describe('style store', () => {
  beforeEach(() => {
    const memoryStorage = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (key: string) => memoryStorage.get(key) ?? null,
        setItem: (key: string, value: string) => { memoryStorage.set(key, value) },
        removeItem: (key: string) => { memoryStorage.delete(key) },
      },
      configurable: true,
    })
    // 模拟 DOM 环境
    const styleMap = new Map<string, string>()
    const attrMap = new Map<string, string>()
    vi.stubGlobal('document', {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => { styleMap.set(k, v) },
          getPropertyValue: (k: string) => styleMap.get(k) ?? '',
          removeProperty: (k: string) => { styleMap.delete(k) },
        },
        setAttribute: (k: string, v: string) => { attrMap.set(k, v) },
        removeAttribute: (k: string) => { attrMap.delete(k) },
        getAttribute: (k: string) => attrMap.get(k) ?? null,
      },
      body: { style: { background: '' } },
    })
    vi.stubGlobal('window', {
      matchMedia: vi.fn(() => ({ matches: false })),
    })
    setActivePinia(createPinia())
    storage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('初始化时加载内置风格包', () => {
    const store = useStyleStore()
    expect(store.packs.length).toBeGreaterThanOrEqual(3)
    expect(store.packs[0].id).toBe('default-gravity')
    expect(store.packs[0].name).toBe('心流科技风')
  })

  it('默认激活第一个风格包', () => {
    const store = useStyleStore()
    expect(store.activeId).toBe('default-gravity')
    expect(store.activePack.id).toBe('default-gravity')
  })

  it('activate 切换风格包', () => {
    const store = useStyleStore()
    const result = store.activate('deep-ocean')
    expect(result).toBe(true)
    expect(store.activeId).toBe('deep-ocean')
  })

  it('activate 无效 ID 返回 false', () => {
    const store = useStyleStore()
    const result = store.activate('non-existent')
    expect(result).toBe(false)
    expect(store.activeId).toBe('default-gravity')
  })

  it('installedPacks 返回 id 和 name', () => {
    const store = useStyleStore()
    const list = store.installedPacks
    expect(list.length).toBeGreaterThanOrEqual(3)
    expect(list[0]).toHaveProperty('id')
    expect(list[0]).toHaveProperty('name')
  })

  it('createFromBaseColor 创建并激活新风格包', () => {
    const store = useStyleStore()
    const before = store.packs.length
    store.createFromBaseColor('测试主题', '#ff6600', 'dark')
    expect(store.packs.length).toBe(before + 1)
    expect(store.activeId).toMatch(/^custom-/)
    expect(store.activePack.name).toBe('测试主题')
  })

  it('createFromBaseColor 重复创建时替换已有包', () => {
    const store = useStyleStore()
    store.createFromBaseColor('测试主题', '#ff6600', 'dark')
    const before = store.packs.length
    store.createFromBaseColor('测试主题', '#ff6600', 'dark')
    expect(store.packs.length).toBe(before) // 替换而非新增
  })

  it('默认纸白：applyEnvironmentConfig 翻转文本/边框为纸白可读', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light' })
    const de = (document as any).documentElement
    expect(de.style.getPropertyValue('--bg-primary')).toBe('#f7f5ef')
    expect(de.style.getPropertyValue('--text-primary')).toBe('#2f2a24')
    expect(de.style.getPropertyValue('--border-color')).toBe('rgba(47, 42, 36, 0.12)')
    expect(de.getAttribute('data-bg')).toBe('light')
  })

  it('显式深色背景可逆（重置回风格包深色派生值）', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light' })
    store.applyEnvironmentConfig({ background: 'dark' })
    const de = (document as any).documentElement
    // 显式深色：纸白标记被移除，data-bg 置空
    expect(de.getAttribute('data-bg')).toBeNull()
    // 翻转令牌重置回当前风格包（default-gravity）派生值，而非：
    // ① 清空落到 design-tokens.css 暖琥珀默认 ② 残留浅底深色文字值
    expect(de.style.getPropertyValue('--text-primary')).toBe('#e8e8ed')
    expect(de.style.getPropertyValue('--text-primary')).not.toBe('#2f2a24')
    expect(de.style.getPropertyValue('--border-color')).toBe('rgba(255,255,255,0.06)')
  })

  // ---- 浅底强调色加深（W1 第二批）----
  // 浅底上浅色强调（紫 #7c6cf0 对比度 3.60 / 苔绿 2.71 / 蓝 1.88）作文字色不可读，
  // 实测占浅底对比度违规 36.4%。解法是按 HLS 保色相压明度，而非硬编码某个紫。

  it('浅底时浅色强调被加深为可读色（保色相）', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
    const de = (document as any).documentElement
    const deep = de.style.getPropertyValue('--accent')
    expect(deep).not.toBe('#7c6cf0')
    expect(deep).toMatch(/^#[0-9a-f]{6}$/i)
    // 保色相：紫的蓝分量必须仍是最大通道
    const n = parseInt(deep.slice(1), 16)
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
    expect(b).toBeGreaterThan(r)
    expect(b).toBeGreaterThan(g)
  })

  it('浅底加深后的强调色对比度达 WCAG AA（≥4.5）', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
    const de = (document as any).documentElement
    const hex = de.style.getPropertyValue('--accent')
    const n = parseInt(hex.slice(1), 16)
    const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    const lum = (c: number) => {
      const x = c / 255
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
    }
    const L = 0.2126 * lum(rgb[0]) + 0.7152 * lum(rgb[1]) + 0.0722 * lum(rgb[2])
    const lb = 0.8969 // 浅底背景 #f5f3ee 的相对亮度
    expect((Math.max(L, lb) + 0.05) / (Math.min(L, lb) + 0.05)).toBeGreaterThanOrEqual(4.5)
  })

  it('已足够深的强调色在浅底下保持不变（不压过头失色）', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light', accentColor: '#1a0a3e' })
    const de = (document as any).documentElement
    expect(de.style.getPropertyValue('--accent')).toBe('#1a0a3e')
  })

  it('切回非浅底时强调色还原为用户原始选色（不永久改变用户资产）', () => {
    const store = useStyleStore()
    store.applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
    const deepened = (document as any).documentElement.style.getPropertyValue('--accent')
    expect(deepened).not.toBe('#7c6cf0')
    store.applyEnvironmentConfig({ background: 'dark', accentColor: '#7c6cf0' })
    expect((document as any).documentElement.style.getPropertyValue('--accent')).toBe('#7c6cf0')
  })

  it('自定义风格包创建后持久化，重载仍可恢复并激活（宪法第2条 超级自定义）', async () => {
    const { flushStorage } = await import('../engine/storage/core')
    const { invalidateCache } = await import('../engine/storage/core')
    const store = useStyleStore()
    store.createFromBaseColor('我的琥珀主题', '#ff6600', 'dark')
    const createdId = store.activeId
    expect(createdId).toMatch(/^custom-/)
    await flushStorage()
    invalidateCache()
    // 模拟重载：清空 pinia + 新建 store 实例，重新 init
    setActivePinia(createPinia())
    const reloaded = useStyleStore()
    reloaded.init()
    expect(reloaded.packs.some(p => p.id === createdId)).toBe(true)
    expect(reloaded.activeId).toBe(createdId)
    expect(reloaded.activePack.name).toBe('我的琥珀主题')
  })

  it('重复创建同名自定义包后重载只恢复一份（不留重复）', async () => {
    const { flushStorage, invalidateCache } = await import('../engine/storage/core')
    const store = useStyleStore()
    store.createFromBaseColor('重复主题', '#ff6600', 'dark')
    store.createFromBaseColor('重复主题', '#ff6600', 'dark')
    await flushStorage()
    invalidateCache()
    setActivePinia(createPinia())
    const reloaded = useStyleStore()
    reloaded.init()
    const matches = reloaded.packs.filter(p => p.name === '重复主题')
    expect(matches.length).toBe(1)
  })

  it('removePack 可卸载自定义风格包，激活态回落到默认内置包并持久化', async () => {
    const { flushStorage, invalidateCache } = await import('../engine/storage/core')
    const store = useStyleStore()
    store.createFromBaseColor('待卸载主题', '#123456', 'dark')
    const id = store.activeId
    await flushStorage()
    expect(store.removePack(id)).toBe(true)
    expect(store.packs.some(p => p.id === id)).toBe(false)
    expect(store.activeId).toBe('default-gravity')
    await flushStorage()
    invalidateCache()
    setActivePinia(createPinia())
    const reloaded = useStyleStore()
    reloaded.init()
    expect(reloaded.packs.some(p => p.id === id)).toBe(false)
    expect(reloaded.activeId).toBe('default-gravity')
  })

  it('removePack 拒绝卸载内置风格包', () => {
    const store = useStyleStore()
    expect(store.removePack('default-gravity')).toBe(false)
    expect(store.packs.some(p => p.id === 'default-gravity')).toBe(true)
  })

  it('importPack 拒绝覆盖内置风格包，合法自定义包可导入并激活', () => {
    const store = useStyleStore()
    const builtin = store.packs.find(p => p.id === 'default-gravity')!
    const baseShare = {
      formatVersion: 1 as const,
      id: 'imported-test-pack',
      name: '导入测试包',
      version: '1.0.0',
      author: 'test',
      description: 'test',
      createdAt: new Date().toISOString(),
      theme: JSON.parse(JSON.stringify(builtin.theme)),
      fonts: builtin.fonts,
      animations: builtin.animations,
    }
    expect(store.importPack({ ...baseShare, id: 'default-gravity' })).toBe(false)
    expect(store.importPack(baseShare)).toBe(true)
    expect(store.activeId).toBe('imported-test-pack')
    expect(store.packs.some(p => p.id === 'imported-test-pack')).toBe(true)
  })
})