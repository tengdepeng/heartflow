import { describe, it, expect, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import type { AppConfig } from '../../../types'
import { useSettingsBackground, isCustomBackground } from '../use-settings-background'

const { putMedia } = vi.hoisted(() => ({ putMedia: vi.fn(async (f: File) => `idb:m_${f.name}`) }))
vi.mock('../media-blob-store', () => ({ putMediaBlob: (file: File) => putMedia(file) }))

function makeConfig(background: Partial<AppConfig['background']> = {}): AppConfig {
  return {
    display: { uploadImageMaxBytes: 2 * 1024 * 1024, uploadVideoMaxBytes: 4 * 1024 * 1024 },
    background: {
      type: 'default',
      presetScene: 'none',
      dataUrl: null,
      mimeType: null,
      fileName: null,
      updatedAt: null,
      ...background,
    },
  } as unknown as AppConfig
}

function makeBridge() {
  return {
    updateBackgroundMedia: vi.fn(),
    setPresetScene: vi.fn(),
    resetBackgroundMedia: vi.fn(),
  }
}

describe('useSettingsBackground · 背景摘要与类型', () => {
  it('默认背景摘要', () => {
    const u = useSettingsBackground(() => makeConfig(), makeBridge())
    expect(u.backgroundSummary.value).toBe('当前正在使用默认背景。')
  })

  it('预设场景摘要用中文标签', () => {
    const u = useSettingsBackground(() => makeConfig({ type: 'preset', presetScene: 'rainy-window' }), makeBridge())
    expect(u.backgroundSummary.value).toBe('当前使用：预设场景 · 雨窗')
  })

  it('未知预设场景回退原始 id', () => {
    const u = useSettingsBackground(() => makeConfig({ type: 'preset', presetScene: 'mystery' as never }), makeBridge())
    expect(u.backgroundSummary.value).toBe('当前使用：预设场景 · mystery')
  })

  it('图片/视频摘要带文件名，typeLabel 五分支', () => {
    const img = useSettingsBackground(() => makeConfig({ type: 'image', fileName: 'a.png' }), makeBridge())
    expect(img.backgroundSummary.value).toBe('当前使用：图片背景 · a.png')
    expect(img.backgroundTypeLabel.value).toBe('图片')
    const vid = useSettingsBackground(() => makeConfig({ type: 'video', fileName: 'b.mp4', muted: false }), makeBridge())
    expect(vid.backgroundSummary.value).toBe('当前使用：视频背景 · b.mp4')
    expect(vid.backgroundTypeLabel.value).toBe('视频')
    const grad = useSettingsBackground(() => makeConfig({ type: 'gradient' }), makeBridge())
    expect(grad.backgroundTypeLabel.value).toBe('渐变')
    const preset = useSettingsBackground(() => makeConfig({ type: 'preset' }), makeBridge())
    expect(preset.backgroundTypeLabel.value).toBe('场景')
  })

  it('gradient 摘要标「渐变背景」，不再误标「图片背景 · 未命名文件」', () => {
    const u = useSettingsBackground(() => makeConfig({ type: 'gradient' }), makeBridge())
    expect(u.backgroundSummary.value).toBe('当前使用：渐变背景')
    expect(u.backgroundSummary.value).not.toContain('图片背景')
    expect(u.backgroundSummary.value).not.toContain('未命名文件')
  })

  it('preset + scene none 残余态标「未选择」，不再误标图片背景', () => {
    const u = useSettingsBackground(() => makeConfig({ type: 'preset', presetScene: 'none' }), makeBridge())
    expect(u.backgroundSummary.value).toBe('当前使用：预设场景 · 未选择')
    expect(u.backgroundSummary.value).not.toContain('图片背景')
  })
})

describe('isCustomBackground · 自定义背景判定单一真源（守遮挡红线）', () => {
  it('default → false（默认零行为变化，宣纸底照旧铺满）', () => {
    expect(isCustomBackground('default')).toBe(false)
  })

  it('image / video / preset / gradient 四类全部 → true（不再漏判 gradient/preset）', () => {
    expect(isCustomBackground('image')).toBe(true)
    expect(isCustomBackground('video')).toBe(true)
    expect(isCustomBackground('preset')).toBe(true)
    expect(isCustomBackground('gradient')).toBe(true)
  })

  it('未来新增类型自动纳入（只用 !== default，不逐个枚举）', () => {
    expect(isCustomBackground('future-type' as AppConfig['background']['type'])).toBe(true)
  })
})

describe('useSettingsBackground · 元信息与静音', () => {
  it('busy 优先提示 / 默认建议 / 无时间 / 有更新时间', () => {
    const cfg = reactive(makeConfig()) as AppConfig
    const u = useSettingsBackground(() => cfg, makeBridge())
    expect(u.backgroundMeta.value).toContain('建议优先使用低体积')
    u.backgroundBusy.value = true
    expect(u.backgroundMeta.value).toContain('正在处理文件')
    u.backgroundBusy.value = false
    cfg.background = { ...cfg.background, type: 'image', updatedAt: null } as AppConfig['background']
    expect(u.backgroundMeta.value).toBe('已导入自定义背景。')
    cfg.background = { ...cfg.background, updatedAt: '2026-01-02T03:04:05.000Z' } as AppConfig['background']
    expect(u.backgroundMeta.value).toContain('最近导入：')
  })

  it('muted===false 才有原声；toggle 只对 video 生效并 switch', () => {
    const cfg = reactive(makeConfig({ type: 'video', muted: false })) as AppConfig
    const bridge = makeBridge()
    const u = useSettingsBackground(() => cfg, bridge)
    expect(u.backgroundHasSound.value).toBe(true)
    u.toggleBackgroundSound()
    expect(bridge.updateBackgroundMedia).toHaveBeenCalledWith(expect.objectContaining({ muted: true }))
    expect(u.backgroundAppliedMessage.value).toBe('视频已设为静音播放。')

    cfg.background = { ...cfg.background, muted: true } as AppConfig['background']
    u.toggleBackgroundSound()
    expect(bridge.updateBackgroundMedia).toHaveBeenLastCalledWith(expect.objectContaining({ muted: false }))
    expect(u.backgroundAppliedMessage.value).toBe('视频已开启原声。')

    cfg.background = { ...cfg.background, type: 'image' } as AppConfig['background']
    bridge.updateBackgroundMedia.mockClear()
    u.toggleBackgroundSound()
    expect(bridge.updateBackgroundMedia).not.toHaveBeenCalled()
  })
})

describe('useSettingsBackground · 预设/渐变/文件', () => {
  it('预设切换与 reset 走 bridge 并给反馈文案', () => {
    const bridge = makeBridge()
    const u = useSettingsBackground(() => makeConfig(), bridge)
    u.selectPresetScene('snowy-night')
    expect(bridge.setPresetScene).toHaveBeenCalledWith('snowy-night')
    expect(u.backgroundAppliedMessage.value).toBe('已切换至「雪夜」')
    u.resetBackgroundMedia()
    expect(bridge.resetBackgroundMedia).toHaveBeenCalled()
    expect(u.backgroundAppliedMessage.value).toBe('已经回到默认背景。')
    expect(u.backgroundError.value).toBe('')
  })

  it('pick 点击文件输入 ref', async () => {
    const u = useSettingsBackground(() => makeConfig(), makeBridge())
    const imgClick = vi.fn()
    const vidClick = vi.fn()
    u.imageInputRef.value = { click: imgClick } as unknown as HTMLInputElement
    u.videoInputRef.value = { click: vidClick } as unknown as HTMLInputElement
    await nextTick()
    u.pickImageBackground()
    u.pickVideoBackground()
    expect(imgClick).toHaveBeenCalled()
    expect(vidClick).toHaveBeenCalled()
  })

  it('渐变：默认角度/色标、编辑与切换走 bridge', () => {
    const bridge = makeBridge()
    const cfg = makeConfig()
    const u = useSettingsBackground(() => cfg, bridge)
    expect(u.currentGradient.value).toEqual({ angle: 160, stops: [{ color: '#1a1208', at: 0 }, { color: '#0a0a0f', at: 100 }] })
    const g = { angle: 90, stops: [{ color: '#fff', at: 0 }] }
    u.onGradientEdit(g)
    expect(bridge.updateBackgroundMedia).toHaveBeenCalledWith(expect.objectContaining({ type: 'gradient', gradient: g }))
    u.setGradientBackground()
    expect(bridge.updateBackgroundMedia).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'gradient' }))
  })

  it('文件类型校验拒绝；大文件不再被体积上限拦下，落 IDB 写 idb: 引用', async () => {
    const bridge = makeBridge()
    const u = useSettingsBackground(() => makeConfig(), bridge)
    const input = { files: [{ type: 'text/plain', size: 10 }], value: 'x' } as unknown as HTMLInputElement
    await u.onBackgroundFileChange({ target: input } as unknown as Event, 'image')
    expect(u.backgroundError.value).toBe('这里只接收图片文件。')
    expect(bridge.updateBackgroundMedia).not.toHaveBeenCalled()

    putMedia.mockClear()
    // 3MB 超过旧 2MB 上限：现在应照常落 IDB，不再报错
    const big = { files: [{ type: 'image/png', size: 3 * 1024 * 1024, name: 'big.png' }], value: 'x' } as unknown as HTMLInputElement
    await u.onBackgroundFileChange({ target: big } as unknown as Event, 'image')
    expect(u.backgroundError.value).toBe('')
    expect(putMedia).toHaveBeenCalledOnce()
    expect(bridge.updateBackgroundMedia).toHaveBeenCalledWith(expect.objectContaining({
      type: 'image', dataUrl: 'idb:m_big.png', fileName: 'big.png',
    }))
  })

  it('无文件直接返回', async () => {
    const bridge = makeBridge()
    const u = useSettingsBackground(() => makeConfig(), bridge)
    const input = { files: null, value: 'x' } as unknown as HTMLInputElement
    await u.onBackgroundFileChange({ target: input } as unknown as Event, 'image')
    expect(bridge.updateBackgroundMedia).not.toHaveBeenCalled()
  })
})
