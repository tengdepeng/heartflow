import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  SHORT_HEIGHT_PX,
  getBreakpointNow,
  isLandscapeShortNow,
  useBreakpoint,
} from '../useBreakpoint'

function setViewport(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true })
  Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true })
  window.dispatchEvent(new Event('resize'))
}

describe('useBreakpoint · 宽度断点 + 方向维度', () => {
  const origW = window.innerWidth
  const origH = window.innerHeight

  beforeEach(() => {
    // 先调用一次以 attach 模块级 resize 监听（单例惰性挂载），再改视口
    useBreakpoint()
    setViewport(1280, 800)
  })
  afterEach(() => {
    setViewport(origW, origH)
  })

  it('宽度断点三档边界不回退（640 / 1024）', () => {
    setViewport(639, 900)
    expect(getBreakpointNow()).toBe('phone')
    setViewport(640, 900)
    expect(getBreakpointNow()).toBe('tablet')
    setViewport(1023, 900)
    expect(getBreakpointNow()).toBe('tablet')
    setViewport(1024, 900)
    expect(getBreakpointNow()).toBe('desktop')
  })

  it('横屏手机 914×412：宽度判 tablet，但 isLandscapeShort 命中（真缺口）', () => {
    setViewport(914, 412)
    expect(getBreakpointNow()).toBe('tablet')
    expect(isLandscapeShortNow()).toBe(true)
  })

  it('竖屏手机 390×844：portrait，不命中矮横屏', () => {
    setViewport(390, 844)
    expect(isLandscapeShortNow()).toBe(false)
  })

  it('桌面 1440×900：landscape 但不矮，不命中', () => {
    setViewport(1440, 900)
    expect(isLandscapeShortNow()).toBe(false)
  })

  it('阈值边界：高度正好 SHORT_HEIGHT_PX 命中，+1 不命中', () => {
    setViewport(900, SHORT_HEIGHT_PX)
    expect(isLandscapeShortNow()).toBe(true)
    setViewport(900, SHORT_HEIGHT_PX + 1)
    expect(isLandscapeShortNow()).toBe(false)
  })

  it('正方形视口按 portrait 处理（宽不大于高）', () => {
    setViewport(800, 800)
    const { orientation, isLandscapeShort } = useBreakpoint()
    expect(orientation.value).toBe('portrait')
    expect(isLandscapeShort.value).toBe(false)
  })

  it('响应式：resize 后 computed 同步更新', () => {
    const { isLandscapeShort, orientation } = useBreakpoint()
    setViewport(390, 844)
    expect(orientation.value).toBe('portrait')
    expect(isLandscapeShort.value).toBe(false)
    setViewport(844, 390)
    expect(orientation.value).toBe('landscape')
    expect(isLandscapeShort.value).toBe(true)
  })
})
