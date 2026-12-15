import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import type { IHardwareKeyMap } from '../reader-page-turn'

const tauriFlag = { value: false }

const { registerMock, unregisterMock } = vi.hoisted(() => ({
  registerMock: vi.fn((_key: string, _cb: () => void): Promise<void> => Promise.resolve()),
  unregisterMock: vi.fn((_key: string): Promise<void> => Promise.resolve()),
}))

vi.mock('@tauri-apps/plugin-global-shortcut', () => ({
  register: (key: string, cb: () => void) => registerMock(key, cb),
  unregister: (key: string) => unregisterMock(key),
}))
vi.mock('../../../utils/platform', () => ({
  isTauri: () => tauriFlag.value,
}))

import { useReaderHardwareKeys } from '../use-reader-hardware-keys'

describe('useReaderHardwareKeys 硬件键翻页', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    tauriFlag.value = false // 默认 Web 环境
    registerMock.mockResolvedValue(undefined)
    unregisterMock.mockResolvedValue(undefined)
  })

  it('Web 环境（非 Tauri）不注册任何键，也不抛错', async () => {
    const enabled = ref(true)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'next' })
    const mode = ref<'paged' | 'scroll'>('paged')
    const go = vi.fn()
    useReaderHardwareKeys({ enabled, keys, mode, goPage: go })
    await Promise.resolve(); await Promise.resolve()
    expect(registerMock).not.toHaveBeenCalled()
  })

  it('默认关：即使 Tauri + 翻页模式也不注册', async () => {
    tauriFlag.value = true
    const enabled = ref(false)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'next' })
    const mode = ref<'paged' | 'scroll'>('paged')
    const go = vi.fn()
    useReaderHardwareKeys({ enabled, keys, mode, goPage: go })
    await Promise.resolve(); await Promise.resolve()
    expect(registerMock).not.toHaveBeenCalled()
  })

  it('滚动模式不注册，仅翻页模式生效', async () => {
    tauriFlag.value = true
    const enabled = ref(true)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'next' })
    const mode = ref<'paged' | 'scroll'>('scroll')
    const go = vi.fn()
    useReaderHardwareKeys({ enabled, keys, mode, goPage: go })
    await Promise.resolve(); await Promise.resolve()
    expect(registerMock).not.toHaveBeenCalled()
  })

  it('Tauri + 翻页模式 + 开启：注册音量上/下，按映射分发上一页/下一页', async () => {
    tauriFlag.value = true
    const enabled = ref(true)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'next' })
    const mode = ref<'paged' | 'scroll'>('paged')
    const go = vi.fn()
    const { active } = useReaderHardwareKeys({ enabled, keys, mode, goPage: go })
    await new Promise(r => setTimeout(r, 0))

    expect(registerMock).toHaveBeenCalledTimes(2)
    const up = registerMock.mock.calls.find(c => c[0] === 'VolumeUp')
    const down = registerMock.mock.calls.find(c => c[0] === 'VolumeDown')
    expect(up).toBeDefined(); expect(down).toBeDefined()
    ;(up![1] as () => void)()
    ;(down![1] as () => void)()
    expect(go).toHaveBeenNthCalledWith(1, -1)
    expect(go).toHaveBeenNthCalledWith(2, 1)
    expect(active.value).toBe(true)
  })

  it('none 动作不注册；关闭时只注销自己注册的键（不碰 unregisterAll）', async () => {
    tauriFlag.value = true
    const enabled = ref(true)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'none' })
    const mode = ref<'paged' | 'scroll'>('paged')
    useReaderHardwareKeys({ enabled, keys, mode, goPage: vi.fn() })
    await new Promise(r => setTimeout(r, 0))

    expect(registerMock).toHaveBeenCalledTimes(1)
    expect(registerMock.mock.calls[0][0]).toBe('VolumeUp')

    enabled.value = false
    await new Promise(r => setTimeout(r, 0))
    expect(unregisterMock).toHaveBeenCalledTimes(1)
    expect(unregisterMock.mock.calls[0][0]).toBe('VolumeUp')
  })

  it('单键注册失败不影响另一键，整体不抛错', async () => {
    tauriFlag.value = true
    registerMock.mockImplementation((key: string) => {
      if (key === 'VolumeUp') return Promise.reject(new Error('occupied'))
      return Promise.resolve()
    })
    const enabled = ref(true)
    const keys = ref<IHardwareKeyMap>({ volumeUp: 'prev', volumeDown: 'next' })
    const mode = ref<'paged' | 'scroll'>('paged')
    const { active } = useReaderHardwareKeys({ enabled, keys, mode, goPage: vi.fn() })
    await new Promise(r => setTimeout(r, 0))
    expect(registerMock).toHaveBeenCalledTimes(2)
    expect(active.value).toBe(true) // 下键成功即视为生效
  })
})
