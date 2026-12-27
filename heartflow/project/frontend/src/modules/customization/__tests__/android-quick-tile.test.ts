// ============================================================
// 下拉快捷开关 · 前端入口单测
// 契约：① 非安卓 UA 零 invoke；② 安卓走 requestAddQuickTile 命令；
//       ③ native 失败降级为可读文案，不抛错。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { safeInvoke } from '../../../engine/tauri-bridge'
import { addQuickTile } from '../android-quick-tile'

vi.mock('../../../engine/tauri-bridge', () => ({ safeInvoke: vi.fn() }))

const mockSafeInvoke = vi.mocked(safeInvoke)
const setUA = (ua: string) => vi.stubGlobal('navigator', { userAgent: ua })
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { vi.unstubAllGlobals() })

describe('android-quick-tile', () => {
  it('桌面 UA 不发 invoke，直接返回不可用文案', async () => {
    setUA(DESKTOP_UA)
    const res = await addQuickTile()
    expect(res.ok).toBe(false)
    expect(res.message).toContain('安卓端')
    expect(mockSafeInvoke).not.toHaveBeenCalled()
  })

  it('安卓 UA 调用 requestAddQuickTile 并透传结果', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true, alreadyAdded: false } })
    const res = await addQuickTile()
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|requestAddQuickTile')
    expect(res).toEqual({ ok: true, alreadyAdded: false })
  })

  it('native 失败时降级为手动添加引导，不抛错', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: false, error: 'plugin missing' })
    const res = await addQuickTile()
    expect(res.ok).toBe(false)
    expect(res.message).toContain('手动添加')
  })
})
