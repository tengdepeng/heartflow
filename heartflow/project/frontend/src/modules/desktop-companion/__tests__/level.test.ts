// 等级派生：与幕僚 AFFINITY_TIERS 同源，好感与互动双门槛
import { describe, expect, it } from 'vitest'
import { deriveCareLevel } from '../level'

describe('deriveCareLevel', () => {
  it('初始为陌路 Lv.1，进度 0/20', () => {
    const d = deriveCareLevel(0, 0)
    expect(d.level).toBe(1)
    expect(d.title).toBe('陌路')
    expect(d.nextTitle).toBe('相识')
    expect(d.current).toBe(0)
    expect(d.next).toBe(20)
    expect(d.ratio).toBe(0)
  })

  it('好感够但互动不足时不升级，进度按互动比例取小', () => {
    const d = deriveCareLevel(25, 2)
    expect(d.level).toBe(1)
    expect(d.ratio).toBeCloseTo(2 / 5)
  })

  it('双门槛都达到才升到相识', () => {
    const d = deriveCareLevel(20, 5)
    expect(d.level).toBe(2)
    expect(d.title).toBe('相识')
    expect(d.nextTitle).toBe('熟稔')
    expect(d.current).toBe(0)
    expect(d.next).toBe(20)
  })

  it('满级羁绊进度封顶', () => {
    const d = deriveCareLevel(100, 300)
    expect(d.title).toBe('羁绊')
    expect(d.nextTitle).toBeNull()
    expect(d.ratio).toBe(1)
  })
})
