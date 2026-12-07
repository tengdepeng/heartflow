// 幕僚球独立窗：非 Tauri 环境零副作用
import { describe, expect, it } from 'vitest'
import { useDesktopCompanionWindow } from '../window'

describe('useDesktopCompanionWindow', () => {
  it('默认不是独立窗', () => {
    expect(useDesktopCompanionWindow().isDesktopCompanionWindow.value).toBe(false)
  })

  it('非 Tauri 环境探测静默失败', async () => {
    const w = useDesktopCompanionWindow()
    await w.detectDesktopCompanionWindow()
    expect(w.isDesktopCompanionWindow.value).toBe(false)
  })

  it('非 Tauri 环境 show/hide/passthrough 静默降级不抛', async () => {
    const w = useDesktopCompanionWindow()
    await expect(w.showDesktopCompanion()).resolves.toBeUndefined()
    await expect(w.hideDesktopCompanion()).resolves.toBeUndefined()
    await expect(w.setCompanionCursorPassthrough(true)).resolves.toBeUndefined()
  })
})
