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

function mountComposable() {
  const rate = ref(1)
  let api!: ReturnType<typeof useSettingsVideoPreview>
  const wrapperComponent = defineComponent({
    setup() {
      api = useSettingsVideoPreview(rate)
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
