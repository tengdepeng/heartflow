// 扩展格式（CBZ，默认关）测试：纯函数摘要 + 开关读写 + 关闭态友好提示
import { describe, it, expect, beforeEach, vi } from 'vitest'

const hoisted = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return { store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (hoisted.store.has(k) ? hoisted.store.get(k) : d),
    setKV: (k: string, v: unknown) => void hoisted.store.set(k, v),
  },
}))

import {
  EXTRA_FORMAT_ON_KEY,
  isExtraFormatsEnabled,
  setExtraFormatsEnabled,
  cbzSummary,
  cbzDisabledText,
} from '../extra-formats'

describe('扩展格式 CBZ（默认关）', () => {
  beforeEach(() => hoisted.store.clear())

  it('默认关闭：未设置时 isExtraFormatsEnabled=false', () => {
    expect(isExtraFormatsEnabled()).toBe(false)
  })

  it('开关可读写', () => {
    setExtraFormatsEnabled(true)
    expect(isExtraFormatsEnabled()).toBe(true)
    expect(hoisted.store.get(EXTRA_FORMAT_ON_KEY)).toBe(true)
    setExtraFormatsEnabled(false)
    expect(isExtraFormatsEnabled()).toBe(false)
  })

  it('cbzSummary 按文件名自然排序、过滤非图片与 __MACOSX', () => {
    const r = cbzSummary('海贼王.cbz', [
      'img/10.png', 'img/2.png', 'img/1.png', 'notes.txt', '__MACOSX/._1.png', 'cover.JPG',
    ])
    expect(r.title).toBe('海贼王')
    expect(r.text).toContain('共 4 页')
    // 自然排序：cover.JPG(c) 在 img/(i) 之前；img 内 1 < 2 < 10
    expect(r.text).toContain('1. cover.JPG')
    expect(r.text).toContain('2. img/1.png')
    expect(r.text).toContain('3. img/2.png')
    expect(r.text).toContain('4. img/10.png')
    expect(r.text).not.toContain('notes.txt')
    expect(r.text).not.toContain('__MACOSX')
  })

  it('cbzSummary 空图片包返回诚实空态', () => {
    const r = cbzSummary('空.cbz', ['readme.txt'])
    expect(r.text).toContain('未找到可识别的图片页')
  })

  it('关闭态提示引导用户开启，不含二进制乱码', () => {
    const t = cbzDisabledText('漫画.cbz')
    expect(t).toContain('漫画')
    expect(t).toContain('默认关闭')
    expect(t).toContain('CBZ')
  })
})
