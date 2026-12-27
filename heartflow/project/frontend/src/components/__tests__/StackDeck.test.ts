// StackDeck 卡片叠：堆叠态、点后卡置顶、左右滑换卡、下滑收起、键盘操作
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StackDeck from '../StackDeck.vue'

const CARDS = [
  { key: 'listen', title: '听书 · 跟读', hint: '朗读控制与节律评分' },
  { key: 'voice', title: '朗读音色', hint: '13 款本地音色' },
]

function make(props: Record<string, unknown> = {}) {
  return mount(StackDeck, {
    props: { modelValue: 0, cards: CARDS, dismissible: true, ...props },
    slots: {
      listen: '<div class="slot-listen">听书内容</div>',
      voice: '<div class="slot-voice">音色内容</div>',
    },
    attachTo: document.body,
  })
}

async function swipe(wrapper: ReturnType<typeof make>, dx: number, dy = 0) {
  const head = wrapper.find('.sdeck-card.is-front .sdeck-card-head')
  await head.trigger('pointerdown', { clientX: 300, clientY: 300, pointerId: 7 })
  await head.trigger('pointermove', { clientX: 300 + dx, clientY: 300 + dy, pointerId: 7 })
  await head.trigger('pointerup', { clientX: 300 + dx, clientY: 300 + dy, pointerId: 7 })
}

describe('StackDeck 卡片叠', () => {
  it('渲染卡片：前卡展开，后卡压在后面（is-front / is-back）', () => {
    const w = make()
    const cards = w.findAll('.sdeck-card')
    expect(cards.length).toBe(2)
    expect(cards[0].classes()).toContain('is-front')
    expect(cards[1].classes()).toContain('is-back')
    expect(cards[0].attributes('aria-hidden')).toBeUndefined()
    expect(cards[1].attributes('aria-hidden')).toBe('true')
    expect(w.find('.slot-listen').exists()).toBe(true)
    expect(w.find('.slot-voice').exists()).toBe(true)
    expect(w.find('.sdeck-card.is-back .sdeck-card-title').text()).toBe('朗读音色')
    // 后卡标题条必须可点击置顶（inert 只能挂在内容区，否则真机点后卡被吞）
    expect(cards[1].attributes('inert')).toBeUndefined()
    expect(cards[1].find('.sdeck-card-body').attributes('inert')).toBeDefined()
    expect(cards[0].find('.sdeck-card-body').attributes('inert')).toBeUndefined()
    w.unmount()
  })

  it('点后卡把它提到最前', async () => {
    const w = make()
    await w.find('.sdeck-card.is-back').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual([1])
    w.unmount()
  })

  it('前卡左滑过阈值 → 下一张；右滑过阈值 → 上一张', async () => {
    const w = make()
    await swipe(w, -80)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([1])
    await swipe(w, 80)
    expect(w.emitted('update:modelValue')?.[1]).toEqual([1]) // front=0 的上一张也是 1（两卡循环）
    w.unmount()
  })

  it('小幅拖动不回弹动作（不 emit）', async () => {
    const w = make()
    await swipe(w, -20)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    w.unmount()
  })

  it('第一张下滑过阈值 → dismiss；第二张下滑不收起', async () => {
    const w = make()
    await swipe(w, 0, 110)
    expect(w.emitted('dismiss')?.length).toBe(1)

    const w2 = make({ modelValue: 1 })
    await swipe(w2, 0, 140)
    expect(w2.emitted('dismiss')).toBeUndefined()
    w.unmount()
    w2.unmount()
  })

  it('键盘 ←/→ 换卡、Esc 收起', async () => {
    const w = make()
    await w.find('.sdeck').trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual([1])
    await w.find('.sdeck').trigger('keydown', { key: 'ArrowLeft' })
    expect(w.emitted('update:modelValue')?.[1]).toEqual([1])
    await w.find('.sdeck').trigger('keydown', { key: 'Escape' })
    expect(w.emitted('dismiss')?.length).toBe(1)
    w.unmount()
  })

  it('后卡样式带旋转/缩放/上移，前卡不带', () => {
    const w = make()
    const front = w.find('.sdeck-card.is-front').element as HTMLElement
    const back = w.find('.sdeck-card.is-back').element as HTMLElement
    expect(front.style.transform).not.toContain('rotate(-')
    // 后卡在 style 属性里被写成 translate3d(0, -40px, 0) scale(0.955) rotate(-1.4deg)
    expect(back.getAttribute('style')).toContain('rotate(-')
    expect(back.getAttribute('style')).toContain('scale(')
    w.unmount()
  })

  it('拖动松手后紧随的 click 被吞掉：不会把刚切走的卡又点回最前', async () => {
    const w = make()
    await swipe(w, -80)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([1])
    // 真机：pointerup 之后浏览器补发 click 落在原前卡上
    await w.find('.sdeck-card.is-front').trigger('click')
    expect(w.emitted('update:modelValue')?.length).toBe(1)
    // 紧接着的一次真实点击不受影响
    await w.find('.sdeck-card.is-back').trigger('click')
    expect(w.emitted('update:modelValue')?.length).toBe(2)
    w.unmount()
  })
})
