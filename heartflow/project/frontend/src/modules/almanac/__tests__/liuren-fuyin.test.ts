// 大六壬伏吟取传细则：中末传递取其刑；初传自刑颠倒日辰；中传自刑取冲。
// 判据来源：上游 metaphysics-engine v0.3.0 liuren.service.js resolveFuyin（本地副本 audit/_oss/liuren.service.js:265-308）。
import { describe, it, expect } from 'vitest'
import { fuyinPassesOf, liurenOf } from '../liuren'

describe('伏吟刑冲取传（fuyinPassesOf）', () => {
  it('常规：中传取初传之刑，末传再取中传之刑', () => {
    const r = fuyinPassesOf('子', '子', '午')
    // 子刑卯、卯刑子（子卯相刑）
    expect(r.middle).toBe('卯')
    expect(r.last).toBe('子')
    expect(r.method).toContain('刑')
  })

  it('初传自刑：颠倒日辰改取另一上神，不再取回自身', () => {
    // 辰自刑；初传来自干上(g1=辰) ⇒ 中传改取支上(g3=戌)
    const r = fuyinPassesOf('辰', '辰', '戌')
    expect(r.middle).toBe('戌')
    // 戌刑丑（丑未戌三刑）
    expect(r.last).toBe('丑')
    expect(r.method).toContain('颠倒日辰')
  })

  it('中传自刑：末传取其冲而非自刑自身', () => {
    // 初传子刑卯；卯非自刑，取卯作中传的场景需中传本身为自刑支。
    // 构造初传辰自刑→改取支上午（自刑支）作中传 ⇒ 末传取午之冲子。
    const r = fuyinPassesOf('辰', '辰', '午')
    expect(r.middle).toBe('午')
    expect(r.last).toBe('子')
    expect(r.method).toContain('冲')
  })

  it('三刑递转：寅刑巳、巳刑申、申刑寅', () => {
    expect(fuyinPassesOf('寅', '寅', '申').middle).toBe('巳')
    expect(fuyinPassesOf('巳', '巳', '申').middle).toBe('申')
    expect(fuyinPassesOf('申', '申', '寅').middle).toBe('寅')
  })

  it('伏吟实盘：无克课体按自任/自信取传，且完整度升为 supported', () => {
    let found = false
    for (let h = 0; h < 24; h++) {
      const c = liurenOf(new Date(2026, 10, 28, h, 15))
      if (!c.passMethod.includes('伏吟')) continue
      found = true
      expect(c.passStatus).toBe('supported')
      expect(c.passMethod).not.toMatch(/未完整|简化|仅供参考/)
      expect(c.notes.join('')).not.toMatch(/未完整|简化|仅供参考/)
      // 中传 = 初传之刑（自刑时颠倒日辰），而非 godOn(初传) —— 伏吟天地盘重合，godOn 恒等自身
      expect(c.threePasses[1]).not.toBe(c.threePasses[0])
      break
    }
    expect(found).toBe(true)
  })
})
