// 柔光玻璃 · 超级自定义开关 + 环境感知 + 关闭零残留
import { describe, expect, it, vi, beforeEach } from 'vitest'

// vi.mock 工厂在 import 提升阶段执行，普通 const 会 TDZ；必须 vi.hoisted
const { kv } = vi.hoisted(() => ({ kv: new Map<string, unknown>() }))
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => { kv.set(k, v) },
  },
}))

import { setSoftGlass, useSoftGlass, refreshSoftGlassEnv, initSoftGlass } from '../soft-glass'

function setAccent(r: number, g: number, b: number) {
  document.documentElement.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`)
}

describe('soft-glass · 柔光玻璃', () => {
  beforeEach(() => {
    kv.clear()
    document.documentElement.style.cssText = ''
  })

  it('默认关闭：不写任何 --hf-sg-* 变量、不挂 html class', () => {
    initSoftGlass()
    expect(useSoftGlass().softGlassEnabled.value).toBe(false)
    expect(document.documentElement.style.getPropertyValue('--hf-sg-tint-r')).toBe('')
    expect(document.documentElement.classList.contains('hf-soft-glass')).toBe(false)
  })

  it('开启：采样环境色并写入自适应 sheen', () => {
    setAccent(212, 165, 116)
    setSoftGlass(true)
    expect(useSoftGlass().softGlassEnabled.value).toBe(true)
    expect(kv.get('ui:soft-glass-on')).toBe(true)
    expect(document.documentElement.classList.contains('hf-soft-glass')).toBe(true)
    const root = document.documentElement.style
    expect(root.getPropertyValue('--hf-sg-tint-r')).toBe('212')
    expect(root.getPropertyValue('--hf-sg-tint-g')).toBe('165')
    expect(root.getPropertyValue('--hf-sg-tint-b')).toBe('116')
    const sheen = Number(root.getPropertyValue('--hf-sg-sheen'))
    expect(sheen).toBeGreaterThanOrEqual(0.25)
    expect(sheen).toBeLessThanOrEqual(0.75)
    setSoftGlass(false)
  })

  it('自适应通透度：亮环境 sheen 更低（压反射避免过曝）', () => {
    setAccent(30, 30, 30); setSoftGlass(true)
    const dark = Number(document.documentElement.style.getPropertyValue('--hf-sg-sheen'))
    setAccent(250, 250, 250); refreshSoftGlassEnv()
    const bright = Number(document.documentElement.style.getPropertyValue('--hf-sg-sheen'))
    expect(bright).toBeLessThan(dark)
    setSoftGlass(false)
  })

  it('关闭：清理全部变量，零残留', () => {
    setAccent(200, 100, 50); setSoftGlass(true)
    expect(document.documentElement.style.getPropertyValue('--hf-sg-tint-r')).toBe('200')
    setSoftGlass(false)
    expect(document.documentElement.style.getPropertyValue('--hf-sg-tint-r')).toBe('')
    expect(document.documentElement.style.getPropertyValue('--hf-sg-sheen')).toBe('')
    expect(document.documentElement.style.getPropertyValue('--hf-sg-px')).toBe('')
    expect(document.documentElement.classList.contains('hf-soft-glass')).toBe(false)
    expect(kv.get('ui:soft-glass-on')).toBe(false)
  })

  it('initSoftGlass 幂等：重复调用不重复挂载监听', () => {
    setAccent(100, 150, 200)
    setSoftGlass(true)
    initSoftGlass(); initSoftGlass() // 开启态重复初始化应幂等
    expect(document.documentElement.classList.contains('hf-soft-glass')).toBe(true)
    expect(document.documentElement.style.getPropertyValue('--hf-sg-tint-b')).toBe('200')
    setSoftGlass(false)
  })
})
