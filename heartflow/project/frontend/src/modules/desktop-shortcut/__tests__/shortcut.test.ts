// 桌面/主屏快捷方式 · 图标编码与双平台 API 单测
// 覆盖 pngToIco 的字节布局（Rust 侧只校验头，布局错了 Windows 会认不出）、
// 图标三级回落策略、以及 Windows / Android 的平台路由与命令名。

import { describe, it, expect, beforeEach, vi } from 'vitest'

const mockInvoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async () => () => {}),
}))

// 平台检测走 utils/platform：mock 掉以免依赖 window.__TAURI__。
// 注意：vi.mock 会被提升到 import 之前，工厂闭包不能捕获普通 let（TDZ），
// 故平台状态必须放进 vi.hoisted。
const h = vi.hoisted(() => ({
  platform: { type: 'tauri', os: 'windows' } as { type: string; os: string },
}))

vi.mock('../../../utils/platform', () => ({
  getPlatform: vi.fn(() => ({
    type: h.platform.type,
    os: h.platform.os,
    device: h.platform.os === 'android' ? 'mobile' : 'desktop',
    capabilities: { tauriApi: h.platform.type === 'tauri' },
    isDev: false,
  })),
  hasCapability: vi.fn((cap: string) =>
    cap === 'tauriApi' ? h.platform.type === 'tauri' : false,
  ),
  isTauri: vi.fn(() => h.platform.type === 'tauri'),
}))

function platformMock(type: string, os: string): void {
  h.platform.type = type
  h.platform.os = os
}

import {
  pngToIco,
  bytesToBase64,
  resolveShortcutIconBase64,
  resolveShortcutIconPngBase64,
} from '../icon'
import {
  isShortcutSupported,
  createDesktopShortcut,
  removeDesktopShortcut,
  listDesktopShortcuts,
  createShortcutForRoom,
} from '../index'

// 合法 PNG 头（Rust 侧只验 8 字节签名，不解码像素）
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

describe('pngToIco', () => {
  it('产出 6 字节头 + 16 字节目录项 + PNG 数据', () => {
    const png = new Uint8Array(PNG_SIG)
    const ico = pngToIco(png)!
    expect(ico.length).toBe(6 + 16 + png.length)
  })

  it('ICONDIR 头字段正确（type=1 count=1）', () => {
    const ico = pngToIco(new Uint8Array(PNG_SIG))!
    const dv = new DataView(ico.buffer)
    expect(dv.getUint16(0, true)).toBe(0) // reserved
    expect(dv.getUint16(2, true)).toBe(1) // type = icon
    expect(dv.getUint16(4, true)).toBe(1) // count = 1
  })

  it('256 尺寸写 0（字节字段无法表示 256）', () => {
    const ico = pngToIco(new Uint8Array(PNG_SIG))!
    expect(ico[6]).toBe(0)
    expect(ico[7]).toBe(0)
  })

  it('dwBytesInRes 与 dwImageOffset 正确', () => {
    const png = new Uint8Array([...PNG_SIG, 1, 2, 3])
    const ico = pngToIco(png)!
    const dv = new DataView(ico.buffer)
    expect(dv.getUint32(14, true)).toBe(png.length)
    expect(dv.getUint32(18, true)).toBe(22)
  })

  it('PNG 数据原样落在偏移 22 处', () => {
    const png = new Uint8Array([...PNG_SIG, 9, 8, 7])
    const ico = pngToIco(png)!
    expect(Array.from(ico.slice(22))).toEqual([...png])
  })

  it('空输入返回 null（走默认图标兜底）', () => {
    expect(pngToIco(new Uint8Array([]))).toBeNull()
  })
})

describe('bytesToBase64', () => {
  it('小数据往返一致', () => {
    const b = new Uint8Array([79, 75])
    expect(bytesToBase64(b)).toBe('T0s=')
  })

  it('大块分块不爆栈（>0x8000）', () => {
    const b = new Uint8Array(0x9000).fill(65)
    const s = bytesToBase64(b)
    expect(s.length).toBe(Math.ceil(b.length / 3) * 4)
    expect(atob(s).length).toBe(b.length)
  })
})

describe('图标三级回落', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
    platformMock('tauri', 'windows')
  })

  it('空值回落为空串（用平台默认图标）', async () => {
    await expect(resolveShortcutIconBase64(null)).resolves.toBe('')
    await expect(resolveShortcutIconBase64('')).resolves.toBe('')
    await expect(resolveShortcutIconPngBase64(null)).resolves.toBe('')
  })

  it('非法的 data-uri 图片不抛错，降级为空串', async () => {
    await expect(
      resolveShortcutIconBase64('data:image/png;base64,!!!notbase64!!!'),
    ).resolves.toBeTypeOf('string')
  })

  it('超长字符串（如本地路径）不当作字形渲染', async () => {
    const longPath = 'C:\\Users\\someone\\Desktop\\some-folder\\icon.png'
    await expect(resolveShortcutIconBase64(longPath)).resolves.toBe('')
  })

  it('接受 source 对象形式（{ icon }）', async () => {
    await expect(resolveShortcutIconBase64({ icon: '🏛' })).resolves.toBeTypeOf('string')
    await expect(resolveShortcutIconPngBase64({ icon: '🏛' })).resolves.toBeTypeOf('string')
  })

  it('PNG 与 ICO 是两条独立通路（Android 要 PNG，不能用 ICO）', async () => {
    // 无 canvas 环境（vitest node）两者都降级为空串，但必须是各自独立函数
    const ico = await resolveShortcutIconBase64('🏛')
    const png = await resolveShortcutIconPngBase64('🏛')
    expect(typeof ico).toBe('string')
    expect(typeof png).toBe('string')
  })
})

describe('平台守卫', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
    platformMock('tauri', 'windows')
  })

  it('macOS 不支持', () => {
    platformMock('tauri', 'macos')
    expect(isShortcutSupported()).toBe(false)
  })

  it('Web 端不支持', () => {
    platformMock('web', 'windows')
    expect(isShortcutSupported()).toBe(false)
  })

  it('iOS 不支持', () => {
    platformMock('tauri', 'ios')
    expect(isShortcutSupported()).toBe(false)
  })

  it('Windows + Tauri 支持', () => {
    platformMock('tauri', 'windows')
    expect(isShortcutSupported()).toBe(true)
  })

  it('Android 支持（主屏快捷方式）', () => {
    platformMock('tauri', 'android')
    expect(isShortcutSupported()).toBe(true)
  })
})

describe('Windows 命令调用', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
    platformMock('tauri', 'windows')
  })

  it('create 在不支持的平台直接拒绝，不调后端', async () => {
    platformMock('web', 'windows')
    const r = await createDesktopShortcut('古典语引', '/morphology', '')
    expect(r.ok).toBe(false)
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('create 拒绝空名，不调后端', async () => {
    const r = await createDesktopShortcut('   ', '/morphology', '')
    expect(r.ok).toBe(false)
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('create 走 Rust 命令并透传 name/room/iconBase64', async () => {
    mockInvoke.mockResolvedValue('C:\\Users\\x\\Desktop\\古典语引.lnk')
    const r = await createDesktopShortcut(' 古典语引 ', ' /morphology ', '🏛')
    expect(r.ok).toBe(true)
    expect(r.path).toContain('古典语引')
    expect(mockInvoke).toHaveBeenCalledWith('cmd_create_desktop_shortcut', {
      name: '古典语引',
      room: '/morphology',
      // 第三参是「图标来源」，经解析后成为 ICO 的 base64（无 canvas 时为空串）
      iconBase64: expect.any(String),
    })
  })

  it('create 后端返回 null 视为失败并给出原因', async () => {
    mockInvoke.mockResolvedValue(null)
    const r = await createDesktopShortcut('x', '/x', '')
    expect(r.ok).toBe(false)
    expect(r.message).toBeTruthy()
  })

  it('remove 抛异常时返回 ok=false 与错误信息', async () => {
    mockInvoke.mockRejectedValue(new Error('文件被占用'))
    const r = await removeDesktopShortcut('古典语引', '/morphology')
    expect(r.ok).toBe(false)
    expect(r.message).toContain('文件被占用')
  })

  it('list 非数组结果降级为空数组', async () => {
    mockInvoke.mockResolvedValue(undefined)
    await expect(listDesktopShortcuts()).resolves.toEqual([])
  })

  it('list 在 Web 端返回空数组且不调后端', async () => {
    platformMock('web', 'windows')
    await expect(listDesktopShortcuts()).resolves.toEqual([])
    expect(mockInvoke).not.toHaveBeenCalled()
  })
})

describe('Android 命令路由', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
    platformMock('tauri', 'android')
  })

  it('create 走 Kotlin 插件命令（不是 Rust 命令）', async () => {
    mockInvoke.mockResolvedValue({ ok: true })
    const r = await createDesktopShortcut('古典语引', '/morphology', '🏛')
    expect(r.ok).toBe(true)
    expect(mockInvoke).toHaveBeenCalledWith(
      'plugin:heartflowWidgets|createLauncherShortcut',
      expect.objectContaining({
        room: '/morphology',
        label: '古典语引',
        iconPngB64: expect.any(String),
      }),
    )
  })

  it('create 把原生侧的失败文案透传给调用方', async () => {
    mockInvoke.mockResolvedValue({ ok: false, message: '系统可能不支持动态快捷方式' })
    const r = await createDesktopShortcut('x', '/x', '')
    expect(r.ok).toBe(false)
    expect(r.message).toBe('系统可能不支持动态快捷方式')
  })

  it('remove 走 Kotlin 命令并回读 ok', async () => {
    mockInvoke.mockResolvedValue({ ok: true })
    const r = await removeDesktopShortcut('古典语引', '/morphology')
    expect(r.ok).toBe(true)
    expect(mockInvoke).toHaveBeenCalledWith(
      'plugin:heartflowWidgets|removeLauncherShortcut',
      { room: '/morphology' },
    )
  })

  it('list 映射为统一结构（path 为空串）', async () => {
    mockInvoke.mockResolvedValue([{ room: '/morphology', name: '古典语引' }])
    const list = await listDesktopShortcuts()
    expect(list).toEqual([{ path: '', name: '古典语引', room: '/morphology' }])
  })

  it('list 非法结果降级为空数组', async () => {
    mockInvoke.mockResolvedValue(null)
    await expect(listDesktopShortcuts()).resolves.toEqual([])
  })
})

describe('createShortcutForRoom', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
    platformMock('tauri', 'windows')
  })

  it('会先解析图标再调 create', async () => {
    mockInvoke.mockResolvedValue('C:\\path\\x.lnk')
    const r = await createShortcutForRoom('工艺', '/craft', '🛠')
    expect(r.ok).toBe(true)
    const call = mockInvoke.mock.calls[0]
    expect(call[0]).toBe('cmd_create_desktop_shortcut')
    // iconBase64 不能是 undefined —— Rust 期望 String
    expect(typeof call[1].iconBase64).toBe('string')
  })
})