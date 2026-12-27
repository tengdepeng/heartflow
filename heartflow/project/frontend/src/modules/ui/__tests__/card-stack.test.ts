import { describe, it, expect } from 'vitest'
import {
  stackDepth,
  resolveStackSwipe,
  stackCardTransform,
  nextStackIndex,
  STACK_SWITCH_PX,
  STACK_DISMISS_PX,
} from '../card-stack'

describe('card-stack · 叠堆层深', () => {
  it('最前卡层深为 0，往后的卡依次 1、2', () => {
    expect(stackDepth(0, 0, 3)).toBe(0)
    expect(stackDepth(1, 0, 2)).toBe(1)
    expect(stackDepth(2, 0, 3)).toBe(2)
  })

  it('循环环绕：front=1 时第 0 张压到第 1 层', () => {
    expect(stackDepth(0, 1, 2)).toBe(1)
    expect(stackDepth(1, 1, 2)).toBe(0)
  })

  it('空叠堆安全返回 0', () => {
    expect(stackDepth(0, 0, 0)).toBe(0)
  })
})

describe('card-stack · 滑动判定', () => {
  const base = { dx: 0, dy: 0, total: 2, dismissible: true, atFirst: true }

  it('横向滑动低于阈值：回弹（null）', () => {
    expect(resolveStackSwipe({ ...base, dx: STACK_SWITCH_PX - 10 })).toBeNull()
    expect(resolveStackSwipe({ ...base, dx: -(STACK_SWITCH_PX - 10) })).toBeNull()
  })

  it('左滑过阈值 → 下一张；右滑过阈值 → 上一张', () => {
    expect(resolveStackSwipe({ ...base, dx: -STACK_SWITCH_PX })).toBe('next')
    expect(resolveStackSwipe({ ...base, dx: STACK_SWITCH_PX })).toBe('prev')
  })

  it('只有一张卡时横滑不切卡', () => {
    expect(resolveStackSwipe({ ...base, total: 1, dx: -200 })).toBeNull()
  })

  it('第一张下滑过阈值 → 收起；未过阈值或不在第一张 → null', () => {
    expect(resolveStackSwipe({ ...base, dy: STACK_DISMISS_PX })).toBe('dismiss')
    expect(resolveStackSwipe({ ...base, dy: STACK_DISMISS_PX - 1 })).toBeNull()
    expect(resolveStackSwipe({ ...base, atFirst: false, dy: 200 })).toBeNull()
    expect(resolveStackSwipe({ ...base, dismissible: false, dy: 200 })).toBeNull()
  })

  it('斜向拖动以主方向判定（纵向为主不切卡，横向为主不收卡）', () => {
    expect(resolveStackSwipe({ ...base, dx: -20, dy: 120 })).toBe('dismiss')
    expect(resolveStackSwipe({ ...base, dx: -120, dy: 60 })).toBe('next')
  })
})

describe('card-stack · 静态变换', () => {
  it('最前卡不偏移不旋转', () => {
    expect(stackCardTransform(0)).toMatchObject({ liftPx: 0, scale: 1, rotateDeg: 0, opacity: 1 })
  })

  it('后卡逐层上移、缩小、左右交替微旋', () => {
    const d1 = stackCardTransform(1)
    const d2 = stackCardTransform(2)
    expect(d1.liftPx).toBeGreaterThan(0)
    expect(d1.liftPx).toBeLessThan(d2.liftPx)
    expect(d1.scale).toBeLessThan(1)
    expect(d2.scale).toBeLessThan(d1.scale)
    expect(d1.rotateDeg).toBeLessThan(0)
    expect(d2.rotateDeg).toBeGreaterThan(0)
  })
})

describe('card-stack · 换卡下标', () => {
  it('next / prev 循环，null 保持不动', () => {
    expect(nextStackIndex(0, 2, 'next')).toBe(1)
    expect(nextStackIndex(1, 2, 'next')).toBe(0)
    expect(nextStackIndex(0, 2, 'prev')).toBe(1)
    expect(nextStackIndex(1, 2, null)).toBe(1)
  })
})
