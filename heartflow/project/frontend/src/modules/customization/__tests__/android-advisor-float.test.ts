// ============================================================
// 幕僚悬浮球 · 前端下发层单测
// 与 android-status-bar.test.ts 同款 mock，锁定三条契约：
//   ① 非 Android WebView 恒零副作用（不发 invoke）；
//   ② Android 侧命令名与参数正确，权限入口不吞错；
//   ③ native 失败降级不冒泡，首屏初始化链不中断。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { safeInvoke } from '../../../engine/tauri-bridge'
import {
  getAdvisorFloatState,
  applyAdvisorFloat,
  openAdvisorFloatPermission,
} from '../android-advisor-float'

vi.mock('../../../engine/tauri-bridge', () => ({ safeInvoke: vi.fn() }))

const mockSafeInvoke = vi.mocked(safeInvoke)
const setUA = (ua: string) => vi.stubGlobal('navigator', { userAgent: ua })
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { vi.unstubAllGlobals() })

describe('android-advisor-float · 平台门控与命令契约', () => {
  it('桌面 UA 下所有下发函数零 invoke、零副作用', async () => {
    setUA(DESKTOP_UA)
    await expect(getAdvisorFloatState()).resolves.toBeNull()
    await expect(applyAdvisorFloat(true)).resolves.toBeNull()
    await expect(openAdvisorFloatPermission()).resolves.toBe(false)
    expect(mockSafeInvoke).not.toHaveBeenCalled()
  })

  it('Android UA 下读状态走已有插件命令', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { enabled: true, permission: true, running: true } })
    await expect(getAdvisorFloatState()).resolves.toEqual({ enabled: true, permission: true, running: true })
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|getAdvisorFloatState')
  })

  it('下发开关携带 on 参数，needPermission 透传给调用方', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true, needPermission: true, running: false } })
    const res = await applyAdvisorFloat(true)
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|setAdvisorFloat', { on: true })
    expect(res?.needPermission).toBe(true)
  })

  it('权限入口走插件命令；native 失败时静默降级为 false，不抛错', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true } })
    await expect(openAdvisorFloatPermission()).resolves.toBe(true)
    mockSafeInvoke.mockResolvedValue({ success: false, error: 'plugin missing' })
    await expect(openAdvisorFloatPermission()).resolves.toBe(false)
  })
})
