import { beforeEach, describe, it, expect, vi } from 'vitest'
import type { useAppearance } from '../../customization/useAppearance'
import { useSettingsAppearanceControls, onAlpha } from '../use-settings-appearance-controls'
import { applyAdvisorFloat, openAdvisorFloatPermission } from '../../customization/android-advisor-float'

vi.mock('../../customization/android-advisor-float', () => ({
  applyAdvisorFloat: vi.fn(),
  openAdvisorFloatPermission: vi.fn(),
}))

type TAppearance = ReturnType<typeof useAppearance>

beforeEach(() => { vi.clearAllMocks() })

function makeAppearance() {
  return {
    autoHideChrome: { value: false },
    advisorFloatOn: { value: false },
    persistentHudOn: { value: false },
    immersiveHint: { value: false },
    sidebarBgMode: { value: 'glass' },
    sidebarBorderEnabled: { value: true },
    sidebarEdgePeek: { value: false },
    sidebarDefaultCollapsed: { value: false },
    setAutoHideChrome: vi.fn(),
    setAdvisorFloatOn: vi.fn(),
    setPersistentHudOn: vi.fn(),
    setImmersiveHint: vi.fn(),
    setImmersiveHintShown: vi.fn(),
    setAutoHideDelay: vi.fn(),
    setSidebarBgMode: vi.fn(),
    setSidebarGlass: vi.fn(),
    setSidebarBorderEnabled: vi.fn(),
    setSidebarEdgePeek: vi.fn(),
    setEdgeBarAlpha: vi.fn(),
    setBgVideoRate: vi.fn(),
    setSidebarDefaultCollapsed: vi.fn(),
  } as unknown as TAppearance
}

function event(value: string): Event {
  return { target: { value } } as unknown as Event
}

describe('useSettingsAppearanceControls · 选项常量', () => {
  it('九组选项逐字保留', () => {
    const u = useSettingsAppearanceControls(makeAppearance())
    expect(u.dialogueShapeOptions.map(o => o.value)).toEqual(['bubble', 'blob', 'arc', 'capsule'])
    expect(u.crystalStyleOptions.map(o => o.value)).toEqual(['facet', 'glass', 'line', 'prism', 'translucent', 'motif', 'pixel'])
    expect(u.sidebarWidthOptions).toEqual([180, 220, 260, 300])
    expect(u.sidebarDensityOptions.map(o => o.value)).toEqual(['compact', 'standard', 'relaxed'])
    expect(u.tileLiteModeOptions.map(o => o.value)).toEqual(['off', 'balanced', 'performance'])
    expect(u.sidebarCollapseModeOptions.map(o => o.value)).toEqual(['hidden', 'rail-flyout', 'rail-expand', 'rail-text', 'three-state'])
    expect(u.sidebarBorderToneOptions.map(o => o.value)).toEqual(['theme', 'accent', 'gold', 'jade', 'frost'])
    expect(u.sidebarBorderWidthOptions).toEqual([0, 1, 2])
    expect(u.sidebarBorderRadiusOptions).toEqual([0, 8, 16, 24])
  })
})

describe('useSettingsAppearanceControls · 开关处理器', () => {
  it('toggleAutoHide 取反当前值', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.toggleAutoHide()
    expect(a.setAutoHideChrome).toHaveBeenCalledWith(true)
  })

  it('toggleImmersiveHint 重开时重置已提示标记', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.toggleImmersiveHint()
    expect(a.setImmersiveHint).toHaveBeenCalledWith(true)
    expect(a.setImmersiveHintShown).toHaveBeenCalledWith(false)
  })

  it('toggleImmersiveHint 关闭时不重置已提示标记', () => {
    const a = makeAppearance()
    ;(a.immersiveHint as { value: boolean }).value = true
    const u = useSettingsAppearanceControls(a)
    u.toggleImmersiveHint()
    expect(a.setImmersiveHint).toHaveBeenCalledWith(false)
    expect(a.setImmersiveHintShown).not.toHaveBeenCalled()
  })

  it('背景模式在 glass/solid 间切换', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.toggleSidebarBgMode()
    expect(a.setSidebarBgMode).toHaveBeenCalledWith('solid')
    ;(a.sidebarBgMode as { value: string }).value = 'solid'
    u.toggleSidebarBgMode()
    expect(a.setSidebarBgMode).toHaveBeenLastCalledWith('glass')
  })

  it('侧栏边框/边缘唤出/默认折叠开关均取反', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.toggleSidebarBorderEnabled()
    u.toggleSidebarEdgePeek()
    u.toggleSidebarDefaultCollapsed()
    expect(a.setSidebarBorderEnabled).toHaveBeenCalledWith(false)
    expect(a.setSidebarEdgePeek).toHaveBeenCalledWith(true)
    expect(a.setSidebarDefaultCollapsed).toHaveBeenCalledWith(true)
  })
})

describe('useSettingsAppearanceControls · 幕僚悬浮球', () => {
  it('开启且未授权 → 写 KV + 拉起系统授权页', async () => {
    vi.mocked(applyAdvisorFloat).mockResolvedValue({ ok: true, needPermission: true, running: false })
    vi.mocked(openAdvisorFloatPermission).mockResolvedValue(true)
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    await u.toggleAdvisorFloat()
    expect(a.setAdvisorFloatOn).toHaveBeenCalledWith(true)
    expect(applyAdvisorFloat).toHaveBeenCalledWith(true)
    expect(openAdvisorFloatPermission).toHaveBeenCalled()
  })

  it('关闭 → 只写 KV、不拉授权页、不下发开启', async () => {
    vi.mocked(applyAdvisorFloat).mockResolvedValue({ ok: true, running: false })
    const a = makeAppearance()
    ;(a.advisorFloatOn as { value: boolean }).value = true
    const u = useSettingsAppearanceControls(a)
    await u.toggleAdvisorFloat()
    expect(a.setAdvisorFloatOn).toHaveBeenCalledWith(false)
    expect(applyAdvisorFloat).not.toHaveBeenCalled()
    expect(openAdvisorFloatPermission).not.toHaveBeenCalled()
  })
})

describe('useSettingsAppearanceControls · 常驻状态条', () => {
  it('默认关 → 开：只写本地 KV，不触碰悬浮球权限链', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.togglePersistentHud()
    expect(a.setPersistentHudOn).toHaveBeenCalledWith(true)
    expect(a.setAdvisorFloatOn).not.toHaveBeenCalled()
    expect(applyAdvisorFloat).not.toHaveBeenCalled()
    expect(openAdvisorFloatPermission).not.toHaveBeenCalled()
  })

  it('已开 → 关：写回 false', () => {
    const a = makeAppearance()
    ;(a.persistentHudOn as { value: boolean }).value = true
    const u = useSettingsAppearanceControls(a)
    u.togglePersistentHud()
    expect(a.setPersistentHudOn).toHaveBeenCalledWith(false)
  })
})

describe('useSettingsAppearanceControls · 滑块处理器', () => {
  it('各滑块把字符串转数值后写入对应 setter', () => {
    const a = makeAppearance()
    const u = useSettingsAppearanceControls(a)
    u.onAutoHideDelay(event('2400'))
    u.onSidebarGlass(event('0.65'))
    u.onEdgeBarAlpha(event('0.4'))
    u.onBgVideoRate(event('1.5'))
    expect(a.setAutoHideDelay).toHaveBeenCalledWith(2400)
    expect(a.setSidebarGlass).toHaveBeenCalledWith(0.65)
    expect(a.setEdgeBarAlpha).toHaveBeenCalledWith(0.4)
    expect(a.setBgVideoRate).toHaveBeenCalledWith(1.5)
  })

  it('onAlpha 通用处理器把 input 值转数值交给 setter', () => {
    const setter = vi.fn()
    onAlpha(setter, event('0.28'))
    expect(setter).toHaveBeenCalledWith(0.28)
  })
})
