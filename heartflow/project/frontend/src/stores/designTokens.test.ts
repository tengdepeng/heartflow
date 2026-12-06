import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDesignTokensStore } from './designTokens'
import { storage } from '../engine/storage'

describe('designTokens store · 自定义令牌档', () => {
  let styles: Map<string, string>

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
    styles = new Map()
    vi.stubGlobal('document', {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => { styles.set(k, v) },
          getPropertyValue: (k: string) => styles.get(k) ?? '',
          removeProperty: (k: string) => { styles.delete(k) },
        },
      },
    })
    setActivePinia(createPinia())
    storage.clear()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('默认关闭时 add 只保存不注入；开启后立即写入 :root', () => {
    const store = useDesignTokensStore()
    expect(store.addCustomToken('--my-color', '#d4a574')).toBeNull()
    expect(styles.has('--my-color')).toBe(false)

    store.setCustomEnabled(true)
    expect(styles.get('--my-color')).toBe('#d4a574')

    store.setCustomEnabled(false)
    expect(styles.has('--my-color')).toBe(false)
  })

  it('关闭再开启后从本地存储恢复，且非法名称被拒绝', () => {
    const store = useDesignTokensStore()
    store.addCustomToken('--my-spacing', '12px')
    store.setCustomEnabled(true)
    expect(store.custom.tokens).toHaveLength(1)

    setActivePinia(createPinia())
    const restored = useDesignTokensStore()
    expect(restored.custom.enabled).toBe(true)
    expect(restored.custom.tokens[0]).toEqual({ varName: '--my-spacing', value: '12px' })

    expect(restored.addCustomToken('--hf-r-md', '2px')).toContain('内置')
    expect(restored.custom.tokens).toHaveLength(1)
  })

  it('删除令牌时撤销 :root 注入', () => {
    const store = useDesignTokensStore()
    store.addCustomToken('--my-color', '#fff')
    store.setCustomEnabled(true)
    expect(styles.has('--my-color')).toBe(true)
    store.removeCustomToken('--my-color')
    expect(styles.has('--my-color')).toBe(false)
    expect(store.custom.tokens).toHaveLength(0)
  })
})
