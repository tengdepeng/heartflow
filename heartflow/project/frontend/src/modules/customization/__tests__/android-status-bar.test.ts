import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { safeInvoke } from '../../../engine/tauri-bridge'
import { applyAndroidStatusBar, ANDROID_STATUS_BAR_COMMAND } from '../android-status-bar'

vi.mock('../../../engine/tauri-bridge', () => ({ safeInvoke: vi.fn() }))

const mockSafeInvoke = vi.mocked(safeInvoke)
const setUA = (ua: string) => vi.stubGlobal('navigator', { userAgent: ua })
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 16; Pixel) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36'

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('安卓系统状态栏原生下发', () => {
  it('非安卓环境零副作用，不发 invoke（Linux UA 含 Android 字样以外）', async () => {
    setUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143 Safari/537.36')
    await expect(applyAndroidStatusBar(true)).resolves.toBe(false)
    expect(mockSafeInvoke).not.toHaveBeenCalled()
  })

  it('安卓隐藏：下发正确命令与参数，并按原生回执返回成功', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true } })
    await expect(applyAndroidStatusBar(true)).resolves.toBe(true)
    expect(mockSafeInvoke).toHaveBeenCalledWith(ANDROID_STATUS_BAR_COMMAND, { hidden: true })
  })

  it('安卓恢复：下发 hidden=false；原生失败时返回 false 且不抛错', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: false, error: 'plugin missing' })
    await expect(applyAndroidStatusBar(false)).resolves.toBe(false)
    expect(mockSafeInvoke).toHaveBeenCalledWith(ANDROID_STATUS_BAR_COMMAND, { hidden: false })
  })
})
