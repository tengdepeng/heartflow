// 幕僚小人姿态状态机单测：低频调度切帧、点击反应、自定义皮肤不打扰、卸载清理。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { FIGURE_FRAMES, DEFAULT_FIGURE_SKIN, useCompanionFigure } from '../useCompanionFigure'
import type { CompanionMood } from '../companion-moods'

function makeHost(getProps: () => { mood?: CompanionMood; enabled?: boolean; src?: string }) {
  return defineComponent({
    setup() {
      const figure = useCompanionFigure({
        mood: () => getProps().mood,
        enabled: () => getProps().enabled !== false,
        baseImage: () => getProps().src,
        settleDelay: 220,
      })
      return () =>
        h('img', {
          src: figure.frameSrc.value,
          class: figure.poseClass.value,
          'data-pose': figure.pose.value,
        })
    },
  })
}

describe('useCompanionFigure', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.01)
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    )
    window.matchMedia = globalThis.matchMedia as unknown as typeof window.matchMedia
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('静置后切到站稳帧，低频调度触发动作并自动回到站立', async () => {
    const w = mount(makeHost(() => ({ mood: 'gentle' })))
    const img = w.find('img')
    expect(img.attributes('src')).toBe(DEFAULT_FIGURE_SKIN)

    vi.advanceTimersByTime(230)
    await w.vm.$nextTick()
    expect(img.attributes('src')).toBe(FIGURE_FRAMES.stand)

    // gentle 最短待机 2400ms + blink 170ms，推进后应进入一次姿态动作
    vi.advanceTimersByTime(2500)
    await w.vm.$nextTick()
    expect(img.attributes('class') || '').toMatch(/cf-pose--/)
    vi.advanceTimersByTime(2000)
    await w.vm.$nextTick()
    expect(w.find('img[data-pose="stand"]').exists()).toBe(true)
    w.unmount()
  })

  it('轻点反应立刻换气质化姿态帧，并在结束后回稳', async () => {
    let reactFn: (() => void) | undefined
    const Host = defineComponent({
      setup() {
        const figure = useCompanionFigure({ mood: () => 'cool' as CompanionMood, settleDelay: 220 })
        reactFn = figure.react
        return () => h('img', { src: figure.frameSrc.value, class: figure.poseClass.value })
      },
    })
    const w = mount(Host)
    reactFn?.()
    await w.vm.$nextTick()
    expect(w.find('img').attributes('src')).toBe(FIGURE_FRAMES.cool)
    expect(w.find('img').attributes('class')).toContain('cf-pose--hold')
    vi.advanceTimersByTime(1000)
    await w.vm.$nextTick()
    expect(w.find('img').attributes('src')).toBe(FIGURE_FRAMES.stand)
    w.unmount()
  })

  it('自定义皮肤（enabled=false）保持原图，不启动帧动画', () => {
    const w = mount(makeHost(() => ({ enabled: false, src: '/companion/custom.png' })))
    expect(w.find('img').attributes('src')).toBe('/companion/custom.png')
    vi.advanceTimersByTime(6000)
    expect(w.find('img').attributes('src')).toBe('/companion/custom.png')
    expect(w.find('img').attributes('class') || '').toBe('')
    w.unmount()
  })
})