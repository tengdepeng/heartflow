// 幕僚球立绘 · 程序化动画组件单测
// 锁定：皮肤可替换、情绪参数生效、点击对话、拖拽吸附、卸载清理。
import { describe, expect, it, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import CompanionSprite from '../CompanionSprite.vue'
import { COMPANION_MOODS } from '../companion-moods'
import { pickTapLine } from '../../../modules/companion/tap-feedback'

afterEach(() => vi.restoreAllMocks())

describe('CompanionSprite', () => {
  it('默认渲染林晓满透明立绘，src 可替换为任意皮肤', () => {
    const w = mount(CompanionSprite)
    expect(w.find('img').attributes('src')).toBe('/companion/linxiaoman.png')

    const custom = mount(CompanionSprite, { props: { src: '/companion/custom.png' } })
    expect(custom.find('img').attributes('src')).toBe('/companion/custom.png')
  })

  it('情绪参数落到滤镜，切换情绪即时更新', async () => {
    const w = mount(CompanionSprite, { props: { mood: 'gentle' } })
    const img = w.find('img').element as HTMLImageElement
    expect(img.style.filter).toBe(COMPANION_MOODS.gentle.filter)

    await w.setProps({ mood: 'lively' })
    expect(img.style.filter).toBe(COMPANION_MOODS.lively.filter)
  })

  it('点击立绘发出 tap 并显示情绪台词（气泡带当前性格表情头像）', async () => {
    const w = mount(CompanionSprite, { props: { draggable: true, mood: 'cool' } })
    await w.trigger('keydown.enter')
    expect(w.emitted('tap')).toHaveLength(1)
    // P0 起台词统一走共享层 TAP_LINES（首次点击 seq=0），不再用 COMPANION_MOODS.line
    expect(w.text()).toContain(pickTapLine('cool', 0))
    const face = w.find('.cs-bubble-face')
    expect(face.exists()).toBe(true)
    expect(face.attributes('aria-label')).toBe('高冷表情')
    expect(face.attributes('style')).toContain('expressions.png')
  })

  it('非拖拽态鼠标点击也能对话（真机可达路径）', async () => {
    const w = mount(CompanionSprite, { props: { mood: 'lively' } })
    await w.trigger('click')
    expect(w.emitted('tap')).toHaveLength(1)
    expect(w.text()).toContain(pickTapLine('lively', 0))
  })

  it('拖动后按水平中心吸附到边缘', async () => {
    const w = mount(CompanionSprite, { props: { draggable: true, width: 100 }, attachTo: document.body })
    // jsdom 的 rect 恒为 0，给宿主一个可判定的宽度
    vi.spyOn(w.element.parentElement!, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 400, bottom: 400, width: 400, height: 400, x: 0, y: 0,
      toJSON: () => ({}),
    } as DOMRect)
    await w.trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 1 })
    await w.trigger('pointermove', { clientX: 60, clientY: 20, pointerId: 1 })
    await w.trigger('pointerup', { clientX: 60, clientY: 20, pointerId: 1 })
    expect(w.emitted('dragend')?.[0]?.[0]).toBe('left')
  })

  it('卸载时取消 rAF，不残留动画循环', () => {
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    const w = mount(CompanionSprite)
    w.unmount()
    expect(cancel).toHaveBeenCalled()
  })
})
