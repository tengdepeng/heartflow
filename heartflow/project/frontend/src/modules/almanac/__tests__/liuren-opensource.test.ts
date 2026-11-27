import { describe, it, expect } from 'vitest'
import { liurenOf } from '../liuren'
import { baziOf } from '../bazi'

/**
 * 开源口径对照回归（qilaidev/metaphysics-engine MIT，见 docs/传统文化算法开源融合对照）。
 * 只坐实有确凿判据的 bug，不含流派分歧。
 */
describe('大六壬 · 开源判据对照', () => {
  it('昴星阴日（冬蛇掩目）：中传取干上神、末传取支上神，不可与阳日同序', () => {
    // 2026-01-03 00:00 日干丁（柔），月将卯占时子，四课上神 g1=戌 g3=辰
    const dt = new Date(2026, 0, 3, 0, 0, 0)
    const p = liurenOf(dt)
    expect('甲丙戊庚壬'.includes(baziOf(dt).day.stem)).toBe(false) // 确为柔日
    expect(p.passMethod.startsWith('昴星')).toBe(true)
    expect(p.courses[0]!.god).toBe('戌') // 干上神
    expect(p.courses[2]!.god).toBe('辰') // 支上神
    // 初传（天盘酉所临地盘）午；中=干上神戌；末=支上神辰
    expect(p.threePasses).toEqual(['午', '戌', '辰'])
  })

  it('昴星阳日（虎视）：中传取支上神、末传取干上神（保持原正确行为）', () => {
    const dt = new Date(2026, 0, 4, 22, 0, 0)
    const p = liurenOf(dt)
    expect('甲丙戊庚壬'.includes(baziOf(dt).day.stem)).toBe(true) // 刚日
    expect(p.passMethod.startsWith('昴星')).toBe(true)
    expect(p.threePasses).toEqual(['丑', '午', '酉']) // 初=酉上神丑、中=g3午、末=g1酉
  })

  it('八专不取遥克：八专日无贼克时先判八专，不被遥克抢先', () => {
    // 2024-02-20 04:00 甲寅（刚日，干寄寅=日支 ⇒ 八专），四课上神 g1=亥 g4=申
    const dt = new Date(2024, 1, 20, 4, 0, 0)
    const p = liurenOf(dt)
    expect(p.passMethod.startsWith('八专')).toBe(true)
    // 阳日：初传自干上神(亥)顺数三位=(亥+2)=丑，中末皆干上神(亥)
    expect(p.threePasses).toEqual(['丑', '亥', '亥'])
  })

  it('八专阴日：初传自第四课上神逆数三位，中末取干上神', () => {
    // 2024-02-25 02:00 己未（柔日，干寄未=日支 ⇒ 八专），四课上神 g1=巳 g4=卯
    const dt = new Date(2024, 1, 25, 2, 0, 0)
    const p = liurenOf(dt)
    expect(p.passMethod.startsWith('八专')).toBe(true)
    // 阴日：初传自四课上神(卯)逆数三位=(卯-2)=丑，中末皆干上神(巳)
    expect(p.threePasses).toEqual(['丑', '巳', '巳'])
  })
})
