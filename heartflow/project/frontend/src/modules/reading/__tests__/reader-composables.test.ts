// ============================================================
// ImmersiveReaderPanel 抽出 composable 的契约测试（TDD 红灯先行）
// 覆盖：免手持（自动滚动/翻页/手势）· 查词弹层 · 状态栏 · 段落批注
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref, computed, type Ref } from 'vue'
import type { ReaderPrefs } from '../immersive-reader'
import type { ParagraphAnnotation } from '../annotation-layer'

type TDictionaryCtxSetPref = <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => void

function makePrefs(overrides: Partial<ReaderPrefs> = {}): Ref<ReaderPrefs> {
  const prefs: ReaderPrefs = {
    mode: 'scroll',
    fontSize: 16,
    lineHeight: 1.8,
    themeId: 'paper',
    charsPerMinute: 500,
    layout: 'horizontal',
    verticalDir: 'rl',
    autoScrollSpeed: 40,
    gestures: { tapLeft: 'prev', tapRight: 'next', swipeUp: 'next', swipeDown: 'prev' },
    autoFlipIntervalSec: 8,
    hyphenate: false,
    textLang: 'zh-CN',
    toolbarItems: {
      progress: true, pageIndicator: true, prevNext: true, dictionary: true, hint: true,
    },
    ...overrides,
  }
  return ref(prefs)
}

beforeEach(() => {
  vi.useRealTimers()
})

describe('useReaderStatus · 状态栏时钟与电量', () => {
  it('时钟按 nowTick 显示 HH:MM，电量 API 缺失时静默降级', async () => {
    const { useReaderStatus } = await import('../use-reader-status')
    const theme = computed(() => ({ bg: '#fff', text: '#000', muted: '#888', accent: '#f00' }))
    const s = useReaderStatus(theme)
    const d = new Date(2026, 0, 2, 9, 5)
    s.nowTick.value = d.getTime()
    expect(s.clockLabel.value).toBe('09:05')
    expect(s.batteryLevel.value).toBeNull()
    expect(s.batteryLabel.value).toBe('')
    expect(s.themeVars.value['--ird-bg']).toBe('#fff')
    expect(() => s.loadBattery()).not.toThrow()
    s.startClock()
    s.stopClock()
  })
})

describe('useReaderAnnotations · 段落批注', () => {
  const ann: ParagraphAnnotation = {
    highlights: [{ id: 'h1', text: '划线', note: '' }],
    thoughts: [{ id: 't1', note: ' 想法 ', createdAt: 0 }],
  } as unknown as ParagraphAnnotation

  it('角标文案聚合划线/想法数，气泡取首条想法', async () => {
    const { useReaderAnnotations } = await import('../use-reader-annotations')
    const a = useReaderAnnotations(() => new Map([[3, ann]]))
    expect(a.hasAnnotations.value).toBe(true)
    expect(a.hasThoughts(3)).toBe(true)
    expect(a.badgeLabel(3)).toBe('1 条划线 · 1 条想法')
    expect(a.badgeTitle(3)).toBe('1 条划线 · 1 条想法（点击查看）')
    expect(a.bubbleText(3)).toBe('想法')
    expect(a.annotHighlights(3)).toHaveLength(1)
    expect(a.badgeLabel(9)).toBe('')
  })

  it('点击同一段落角标展开/收起', async () => {
    const { useReaderAnnotations } = await import('../use-reader-annotations')
    const a = useReaderAnnotations(() => new Map([[3, ann]]))
    a.toggleAnnot(3)
    expect(a.openAnnot.value).toBe(3)
    a.toggleAnnot(3)
    expect(a.openAnnot.value).toBeNull()
  })
})

describe('useReaderDictionary · 查词弹层与工具条', () => {
  it('弹层坐标夹取在视口内，超长选区不弹', async () => {
    const { useReaderDictionary } = await import('../use-reader-dictionary')
    const prefs = makePrefs()
    const setPref = vi.fn()
    const onTextSelect = vi.fn()
    const onParagraphClick = vi.fn()
    const d = useReaderDictionary({
      prefs,
      setPref: setPref as unknown as TDictionaryCtxSetPref,
      onTextSelect,
      onParagraphClick,
    })
    d.showWordPopup('test', -20, 99999)
    expect(d.wordPopup.value?.x).toBe(8)
    expect(d.wordPopup.value?.y).toBeGreaterThan(0)
    d.closeWordPopup()
    expect(d.wordPopup.value).toBeNull()
    d.onParagraphClick(2, '正文')
    expect(onParagraphClick).toHaveBeenCalledWith(2, '正文')
  })

  it('工具条勾选写入 prefs，不改动其他项', async () => {
    const { useReaderDictionary } = await import('../use-reader-dictionary')
    const prefs = makePrefs()
    const setPref = vi.fn()
    const d = useReaderDictionary({
      prefs,
      setPref: setPref as unknown as TDictionaryCtxSetPref,
      onTextSelect: vi.fn(),
      onParagraphClick: vi.fn(),
    })
    d.setToolbarItem('dictionary', false)
    expect(setPref).toHaveBeenCalledWith('toolbarItems', {
      progress: true, pageIndicator: true, prevNext: true, dictionary: false, hint: true,
    })
  })
})

describe('useReaderHandsfree · 自动滚动/翻页与手势', () => {
  function makeCtx(overrides: Partial<ReaderPrefs> = {}) {
    const prefs = makePrefs(overrides)
    const setPref = vi.fn((k: keyof ReaderPrefs, v: never) => {
      prefs.value = { ...prefs.value, [k]: v }
    })
    const scrollerRef = ref<HTMLElement | null>(null)
    const currentPage = ref(0)
    const totalPages = ref(3)
    const fullscreen = ref(false)
    const goPage = vi.fn() as unknown as (delta: number, fromAuto?: boolean) => void
    return { prefs, setPref: setPref as unknown as TDictionaryCtxSetPref, scrollerRef, currentPage, totalPages, fullscreen, goPage }
  }

  it('自动滚动仅滚动模式可启动，翻页模式点击无效', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx({ mode: 'paged' })
    const h = useReaderHandsfree(ctx)
    h.toggleAutoScroll()
    expect(h.autoScrollPlaying.value).toBe(false)
    ctx.prefs.value = { ...ctx.prefs.value, mode: 'scroll' }
    h.toggleAutoScroll()
    expect(h.autoScrollPlaying.value).toBe(true)
    h.stopAutoScroll()
    expect(h.autoScrollPlaying.value).toBe(false)
  })

  it('自动翻页仅翻页模式可启动，末页不启动', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx({ mode: 'paged' })
    const h = useReaderHandsfree(ctx)
    ctx.currentPage.value = 2
    h.toggleAutoFlip()
    expect(h.autoFlipPlaying.value).toBe(false)
    ctx.currentPage.value = 0
    h.toggleAutoFlip()
    expect(h.autoFlipPlaying.value).toBe(true)
    h.stopAutoFlip()
    expect(h.autoFlipPlaying.value).toBe(false)
  })

  it('热区边界：首页禁用上一页，末页禁用下一页', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx({ mode: 'paged' })
    const h = useReaderHandsfree(ctx)
    expect(h.hotzoneDisabled('tapLeft')).toBe(true)
    expect(h.hotzoneDisabled('tapRight')).toBe(false)
    ctx.currentPage.value = 2
    expect(h.hotzoneDisabled('tapRight')).toBe(true)
  })

  it('手势分发：fullscreen/autoscroll/prev/next 各自触发', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx({ mode: 'paged', gestures: { tapLeft: 'fullscreen', tapRight: 'next', swipeUp: 'none', swipeDown: 'prev' } })
    const h = useReaderHandsfree(ctx)
    h.handleGesture('tapLeft')
    expect(ctx.fullscreen.value).toBe(true)
    h.handleGesture('tapRight')
    expect(ctx.goPage).toHaveBeenCalledWith(1)
    h.handleGesture('swipeUp')
    expect(ctx.goPage).toHaveBeenCalledTimes(1)
  })

  it('手势配置与速度步进写入 prefs', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx()
    const h = useReaderHandsfree(ctx)
    h.setGesture('tapLeft', 'next')
    expect(ctx.setPref).toHaveBeenCalledWith('gestures', expect.objectContaining({ tapLeft: 'next' }))
    h.bumpAutoScroll(10)
    expect(ctx.setPref).toHaveBeenCalledWith('autoScrollSpeed', 50)
    h.bumpAutoFlip(3)
    expect(ctx.setPref).toHaveBeenCalledWith('autoFlipIntervalSec', 11)
  })

  it('卸载清理：停止自动滚动与翻页', async () => {
    const { useReaderHandsfree } = await import('../use-reader-handsfree')
    const ctx = makeCtx({ mode: 'paged' })
    const h = useReaderHandsfree(ctx)
    h.toggleAutoFlip()
    h.dispose()
    expect(h.autoFlipPlaying.value).toBe(false)
  })
})
