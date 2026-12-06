// ============================================================
// 用机记录 · 前端下发层单测
// 锁定：① 非 Android 零副作用；② 命令名/参数正确；
//       ③ native 失败静默降级；④ 纯函数映射正确（排序/过滤/未知包名回退）。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { safeInvoke } from '../../../engine/tauri-bridge'
import {
  getUsageStatsState,
  setUsageStats,
  openUsageStatsPermission,
  readUsageStats,
  toUsageChartItems,
} from '../android-usage-stats'

vi.mock('../../../engine/tauri-bridge', () => ({ safeInvoke: vi.fn() }))

const mockSafeInvoke = vi.mocked(safeInvoke)
const setUA = (ua: string) => vi.stubGlobal('navigator', { userAgent: ua })
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { vi.unstubAllGlobals() })

describe('android-usage-stats · 平台门控与命令契约', () => {
  it('桌面 UA 下所有下发函数零 invoke、零副作用', async () => {
    setUA(DESKTOP_UA)
    await expect(getUsageStatsState()).resolves.toBeNull()
    await expect(setUsageStats(true)).resolves.toBeNull()
    await expect(openUsageStatsPermission()).resolves.toBe(false)
    await expect(readUsageStats()).resolves.toBeNull()
    expect(mockSafeInvoke).not.toHaveBeenCalled()
  })

  it('Android UA 下读状态走已有插件命令', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { enabled: true, permission: false, running: false } })
    await expect(getUsageStatsState()).resolves.toEqual({ enabled: true, permission: false, running: false })
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|getUsageStatsState')
  })

  it('下发开关携带 on 参数，needPermission 透传给调用方', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true, needPermission: true, running: false } })
    const res = await setUsageStats(true)
    expect(res?.needPermission).toBe(true)
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|setUsageStats', { on: true })
  })

  it('授权页入口不吞错', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockResolvedValue({ success: true, data: { ok: true } })
    await expect(openUsageStatsPermission()).resolves.toBe(true)
    expect(mockSafeInvoke).toHaveBeenCalledWith('plugin:heartflowWidgets|openUsageStatsPermission')
  })

  it('native 失败静默降级为 null，不冒泡', async () => {
    setUA(ANDROID_UA)
    mockSafeInvoke.mockRejectedValue(new Error('native down'))
    await expect(readUsageStats()).resolves.toBeNull()
    await expect(getUsageStatsState()).resolves.toBeNull()
  })
})

describe('toUsageChartItems · 纯函数映射', () => {
  const labelOf = (pkg: string) => ({ 'com.wechat': '微信', 'com.chrome': '浏览器' })[pkg] ?? ''

  it('未授权/无数据 → 空数组（零强制）', () => {
    expect(toUsageChartItems(undefined, labelOf)).toEqual([])
    expect(toUsageChartItems([], labelOf)).toEqual([])
  })

  it('按分钟降序 + 中文名映射 + 未知包名回退短名', () => {
    const items = [
      { package: 'com.unknown.app', minutes: 12 },
      { package: 'com.wechat', minutes: 95.5 },
      { package: 'com.chrome', minutes: 40 },
    ]
    expect(toUsageChartItems(items, labelOf)).toEqual([
      { label: '微信', value: 95.5, pkg: 'com.wechat' },
      { label: '浏览器', value: 40, pkg: 'com.chrome' },
      { label: 'app', value: 12, pkg: 'com.unknown.app' },
    ])
  })

  it('脏数据（零时长/NaN/非字符串包名）过滤，limit 生效', () => {
    const items = [
      { package: 'com.wechat', minutes: 0 },
      { package: 'com.chrome', minutes: NaN },
      { package: '', minutes: 50 },
      { package: 'com.wechat', minutes: 30 },
      { package: 'com.chrome', minutes: 20 },
    ]
    expect(toUsageChartItems(items, labelOf, 1)).toEqual([
      { label: '微信', value: 30, pkg: 'com.wechat' },
    ])
  })
})
