import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'

const mocks = vi.hoisted(() => ({
  setPreviewOwnsAudio: vi.fn(),
  setPreviewFollows: vi.fn(),
  setPreviewActive: vi.fn(),
  bindPreview: vi.fn(),
  unbindPreview: vi.fn(),
  useVideoRateGuard: vi.fn(),
  resolveMediaSrc: vi.fn(async (ref: string) => `blob:${ref}`),
}))

vi.mock('../media-blob-store', () => ({
  IDB_PREFIX: 'idb:',
  resolveMediaSrc: (...args: any[]) => (mocks.resolveMediaSrc as any)(...args),
}))

vi.mock('../../background', () => ({
  useBackgroundPreviewAudio: () => ({
    previewOwnsAudio: { value: false },
    setPreviewOwnsAudio: mocks.setPreviewOwnsAudio,
  }),
  useBackgroundVideoSync: () => ({
    previewFollowsGlobal: { value: false },
    setPreviewFollows: mocks.setPreviewFollows,
    setPreviewActive: mocks.setPreviewActive,
    bindPreview: mocks.bindPreview,
    unbindPreview: mocks.unbindPreview,
  }),
}))
vi.mock('../../background/useVideoRateGuard', () => ({ useVideoRateGuard: mocks.useVideoRateGuard }))

import { useSettingsVideoPreview } from '../use-settings-video-preview'

function mountComposable(
  background?: { readonly value: { type?: string; dataUrl?: string | null } | null },
) {
  const rate = ref(1)
  let api!: ReturnType<typeof useSettingsVideoPreview>
  const wrapperComponent = defineComponent({
    setup() {
      api = background
        ? useSettingsVideoPreview(rate, background)
        : useSettingsVideoPreview(rate)
      return () => null
    },
  })
  const wrapper = mount(wrapperComponent)
  return { wrapper, api, rate }
}

beforeEach(() => vi.clearAllMocks())

describe('useSettingsVideoPreview · 生命周期接线', () => {
  it('挂载时抢占音频、绑定预览、激活预览并立即应用速率', () => {
    mountComposable()
    expect(mocks.setPreviewOwnsAudio).toHaveBeenCalledWith(true)
    expect(mocks.bindPreview).toHaveBeenCalledTimes(1)
    expect(mocks.setPreviewActive).toHaveBeenCalledWith(true)
    expect(mocks.useVideoRateGuard).toHaveBeenCalledTimes(1)
  })

  it('卸载时释放音频、停激活、解绑预览', () => {
    const { wrapper } = mountComposable()
    wrapper.unmount()
    expect(mocks.setPreviewOwnsAudio).toHaveBeenLastCalledWith(false)
    expect(mocks.setPreviewActive).toHaveBeenLastCalledWith(false)
    expect(mocks.unbindPreview).toHaveBeenCalledTimes(1)
  })

  it('bindPreview 的 getter 返回当前 previewVideoRef 元素', () => {
    const { api } = mountComposable()
    const video = { playbackRate: 1 } as HTMLVideoElement
    api.previewVideoRef.value = video
    const getter = mocks.bindPreview.mock.calls[0][0] as () => HTMLVideoElement | null
    expect(getter()).toEqual(video)
  })
})

describe('useSettingsVideoPreview · 速率与跟随开关', () => {
  it('速率变化时写入预览元素', async () => {
    const { api, rate } = mountComposable()
    const video = { playbackRate: 1 } as HTMLVideoElement
    api.previewVideoRef.value = video
    rate.value = 1.5
    await nextTick()
    expect(video.playbackRate).toBe(1.5)
  })

  it('togglePreviewFollowsGlobal 取反当前跟随状态', () => {
    const { api } = mountComposable()
    api.togglePreviewFollowsGlobal()
    expect(mocks.setPreviewFollows).toHaveBeenCalledWith(true)
  })
})

describe('useSettingsVideoPreview · 背景预览地址', () => {
  it('直接 dataUrl 原样作为预览地址', async () => {
    const bg = ref<{ type?: string; dataUrl?: string | null }>({
      type: 'image',
      dataUrl: 'data:image/png;base64,AA==',
    })
    const { api } = mountComposable(bg)
    await nextTick()
    expect(api.previewSrc.value).toBe('data:image/png;base64,AA==')
  })

  it('idb: 本地引用解析为 objectURL，清空背景后预览地址归 null', async () => {
    const bg = ref<{ type?: string; dataUrl?: string | null }>({
      type: 'video',
      dataUrl: 'idb:m_7',
    })
    const { api } = mountComposable(bg)
    await Promise.resolve()
    await nextTick()
    expect(mocks.resolveMediaSrc).toHaveBeenCalledWith('idb:m_7')
    expect(api.previewSrc.value).toBe('blob:idb:m_7')

    bg.value = { type: 'default', dataUrl: null }
    await nextTick()
    expect(api.previewSrc.value).toBeNull()
  })
})
