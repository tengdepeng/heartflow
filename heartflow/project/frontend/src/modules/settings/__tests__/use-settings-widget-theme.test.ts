import { describe, it, expect, vi } from 'vitest'
import type { NativeWidgetThemePatch } from '../../desktop-widget/theme'
import { useSettingsWidgetTheme } from '../use-settings-widget-theme'

const ACCENTS = [
  { id: 'amber', label: '暖琥珀', value: '#d4a15a' },
  { id: 'jade', label: '玉绿', value: '#5ab8a0' },
]

function makeDeps(initial: NativeWidgetThemePatch = {}) {
  let patch: NativeWidgetThemePatch = { ...initial }
  const deps = {
    accentPresets: ACCENTS,
    readPatch: vi.fn(() => ({ ...patch })),
    writePatch: vi.fn((p: NativeWidgetThemePatch) => { patch = { ...p } }),
    clearPatch: vi.fn(() => { patch = {} }),
    pushSnapshot: vi.fn(),
  }
  return deps
}

describe('useSettingsWidgetTheme · 桌面小组件独立配色', () => {
  it('透传预设色板，初始读当前 patch', () => {
    const deps = makeDeps({ bg: '#181e30', accent: '#d4a15a' })
    const u = useSettingsWidgetTheme(deps)
    expect(u.nativeWidgetBgPresets.map(p => p.value)).toEqual(['#181e30', '#2a2118', '#1d2b2e', '#f2ede4'])
    expect(u.nativeWidgetAccentPresets).toBe(ACCENTS)
    expect(u.nativeWidgetPatch.value).toEqual({ bg: '#181e30', accent: '#d4a15a' })
  })

  it('设置单字段保留其余字段并推送快照', () => {
    const deps = makeDeps({ bg: '#181e30', accent: '#d4a15a' })
    const u = useSettingsWidgetTheme(deps)
    u.setNativeWidgetTheme({ accent: '#5ab8a0' })
    expect(deps.writePatch).toHaveBeenCalledWith({ bg: '#181e30', accent: '#5ab8a0' })
    expect(u.nativeWidgetPatch.value).toEqual({ bg: '#181e30', accent: '#5ab8a0' })
    expect(deps.pushSnapshot).toHaveBeenCalledTimes(1)
  })

  it('重置清空 patch 并推送快照', () => {
    const deps = makeDeps({ bg: '#181e30', accent: '#d4a15a' })
    const u = useSettingsWidgetTheme(deps)
    u.resetNativeWidgetTheme()
    expect(deps.clearPatch).toHaveBeenCalledTimes(1)
    expect(u.nativeWidgetPatch.value).toEqual({})
    expect(deps.pushSnapshot).toHaveBeenCalledTimes(1)
  })

  it('写入后 patch 由 readPatch 重新读取（不信任写入值）', () => {
    const deps = makeDeps()
    deps.readPatch.mockReturnValueOnce({}).mockReturnValueOnce({ bg: '#f2ede4' })
    const u = useSettingsWidgetTheme(deps)
    u.setNativeWidgetTheme({ bg: '#f2ede4' })
    expect(u.nativeWidgetPatch.value).toEqual({ bg: '#f2ede4' })
  })
})
