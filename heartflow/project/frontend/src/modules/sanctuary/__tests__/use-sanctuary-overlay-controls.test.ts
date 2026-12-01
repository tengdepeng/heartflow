// Sanctuary.vue 桌面静默覆盖 UI 控制簇抽出 — 功能守恒（门控文案 + 9 个 handler）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

// ref 置于顶层：模块加载即初始化，vi.mock 工厂在动态导入时才调用，可安全引用。
const userWantsOverlay = ref(true)
const lockModeWantsOverlay = ref(false)
const sessionLocked = ref(false)
const isAllowed = ref(true)
const isActive = ref(true)
const lastError = ref('')
const overlayForm = ref('silent')
const overlayForms = [{ id: 'silent', label: '静默' }]
const showBeacon = ref(true)
const showHint = ref(false)
const glowIntensity = ref(0.6)

const m = vi.hoisted(() => ({
  toggle: vi.fn(async () => true),
  enableLockMode: vi.fn(async () => true),
  disableLockMode: vi.fn(async () => true),
  setForm: vi.fn(async () => true),
  setContent: vi.fn(async () => true),
}))

vi.mock('../useDesktopSilentOverlay', () => ({
  useDesktopSilentOverlay: () => ({
    userWantsOverlay,
    lockModeWantsOverlay,
    sessionLocked,
    isAllowed,
    isActive,
    lastError,
    overlayForm,
    overlayForms,
    showBeacon,
    showHint,
    glowIntensity,
    toggle: m.toggle,
    enableLockMode: m.enableLockMode,
    disableLockMode: m.disableLockMode,
    setForm: m.setForm,
    setContent: m.setContent,
  }),
}))

import { useSanctuaryOverlayControls } from '../use-sanctuary-overlay-controls'

beforeEach(() => {
  vi.clearAllMocks()
  userWantsOverlay.value = true
  lockModeWantsOverlay.value = false
  sessionLocked.value = false
  isAllowed.value = true
  isActive.value = true
  overlayForm.value = 'silent'
  showBeacon.value = true
  showHint.value = false
  glowIntensity.value = 0.6
})

describe('useSanctuaryOverlayControls 门控文案', () => {
  it('主开关文案三态：禁用 / 已开启 / 开启后', () => {
    const c = useSanctuaryOverlayControls()
    expect(c.overlayToggleDesc.value).toContain('已开启 · 桌面常驻静默暖光')
    isAllowed.value = false
    expect(c.overlayToggleDesc.value).toBe('安全岛开启且为桌面端时可用')
    isAllowed.value = true
    userWantsOverlay.value = false
    expect(c.overlayToggleDesc.value).toContain('开启后')
  })

  it('锁屏文案：禁用 / 未开启 / 已开启未锁屏 / 锁屏中已生效', () => {
    const c = useSanctuaryOverlayControls()
    expect(c.lockModeDesc.value).toContain('开启后仅在系统锁屏')
    lockModeWantsOverlay.value = true
    expect(c.lockModeDesc.value).toContain('锁屏时自动浮现')
    sessionLocked.value = true
    expect(c.lockModeDesc.value).toContain('已生效 · 锁屏中')
    isAllowed.value = false
    expect(c.lockModeDesc.value).toBe('安全岛开启且为桌面端时可用')
  })
})

describe('useSanctuaryOverlayControls handler 门控与透传', () => {
  it('主开关/锁屏开关：透传 toggle，按当前态选 enable/disable', async () => {
    const c = useSanctuaryOverlayControls()
    await c.onToggleDesktopOverlay()
    expect(m.toggle).toHaveBeenCalledTimes(1)
    await c.onToggleLockMode()
    expect(m.enableLockMode).toHaveBeenCalledTimes(1)
    lockModeWantsOverlay.value = true
    await c.onToggleLockMode()
    expect(m.disableLockMode).toHaveBeenCalledTimes(1)
  })

  it('形态/内容切换受 isAllowed 门控，禁用时零调用', async () => {
    const c = useSanctuaryOverlayControls()
    await c.onSelectForm('breath')
    expect(m.setForm).toHaveBeenCalledWith('breath')
    await c.onToggleBeacon()
    expect(m.setContent).toHaveBeenCalledWith({ showBeacon: false })
    await c.onToggleHint()
    expect(m.setContent).toHaveBeenCalledWith({ showHint: true })
    isAllowed.value = false
    await c.onSelectForm('timeline')
    await c.onToggleBeacon()
    await c.onToggleHint()
    expect(m.setForm).toHaveBeenCalledTimes(1)
    expect(m.setContent).toHaveBeenCalledTimes(2)
  })

  it('强度滑杆：input 只本地预览(false)，change 一次性重建(true)', async () => {
    const c = useSanctuaryOverlayControls()
    c.onIntensityInput({ target: { value: '0.8' } } as unknown as Event)
    expect(m.setContent).toHaveBeenCalledWith({ glowIntensity: 0.8 }, false)
    await c.onIntensityChange({ target: { value: '0.9' } } as unknown as Event)
    expect(m.setContent).toHaveBeenCalledWith({ glowIntensity: 0.9 }, true)
  })

  it('透出模板直接消费的状态（含 overlayForms / lastError）', () => {
    const c = useSanctuaryOverlayControls()
    expect(c.isAllowed.value).toBe(true)
    expect(c.isActive.value).toBe(true)
    expect(c.overlayForms).toBe(overlayForms)
    expect(c.lastError.value).toBe('')
    expect(c.glowIntensity.value).toBe(0.6)
  })
})
