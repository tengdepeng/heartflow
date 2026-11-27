import { describe, it, expect } from 'vitest'
import {
  shehaiDepthOf, resolveShehaiOf, biezeInitialOf, fanyinYimaOf, liurenOf,
} from '../liuren'

/**
 * 九宗门细则补全（qilaidev/metaphysics-engine MIT，判据见 docs/传统文化算法开源融合对照）。
 * 锁定四条上游口径：① 涉害深浅随课体变 ② 平局取临地盘孟仲而非候选自身 ③ 别责阳合阴三合 ④ 返吟无克取驿马。
 * 只呈现结构，不涉及吉凶断语。
 */
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

/** 构造天盘：地盘索引 → 天盘支；未指定位置顺填剩余支 */
function plateWith(entries: Record<number, string>): string[] {
  const used = Object.values(entries)
  const rest = BRANCHES.filter(b => !used.includes(b))
  const out = new Array<string>(12).fill('')
  for (const [i, b] of Object.entries(entries)) out[Number(i)] = b
  let k = 0
  for (let i = 0; i < 12; i++) if (!out[i]) out[i] = rest[k++]!
  return out
}

describe('大六壬 · 九宗门细则', () => {
  describe('涉害深浅：自天盘支所乘地盘位顺行归本家，计数随课体变', () => {
    it('水神临卯：下贼上数受克（3），上克下数所克（2），不可一律按受克', () => {
      const plate = plateWith({ 3: '子' }) // 天盘子压地盘卯
      expect(shehaiDepthOf('子', plate, 'received')).toBe(3) // 辰未戌土克水
      expect(shehaiDepthOf('子', plate, 'inflicted')).toBe(2) // 水克巳午火
    })

    it('本家位涉害为零', () => {
      const plate = plateWith({ 0: '子' })
      expect(shehaiDepthOf('子', plate, 'received')).toBe(0)
      expect(shehaiDepthOf('子', plate, 'inflicted')).toBe(0)
    })
  })

  describe('涉害平局：孟仲季看候选所临地盘位，不是候选支自身', () => {
    it('唯一临孟者取见机', () => {
      // 寅压寅(MENG)、子压子(仲)，两者皆在本家 depth=0
      const plate = plateWith({ 2: '寅', 0: '子' })
      const r = resolveShehaiOf(['子', '寅'], plate, true, '干上', '支上', 'received')
      expect(r.method).toBe('见机')
      expect(r.initial).toBe('寅')
    })

    it('无孟而唯一临仲者取察微', () => {
      const plate = plateWith({ 0: '子', 4: '辰' }) // 子临子(仲)、辰临辰(季)
      const r = resolveShehaiOf(['子', '辰'], plate, true, '干上', '支上', 'received')
      expect(r.method).toBe('察微')
      expect(r.initial).toBe('子')
    })

    it('孟仲皆不能决：阳日取干上神、阴日取支上神（复等）', () => {
      const plate = plateWith({ 4: '辰', 10: '戌' }) // 皆临季
      expect(resolveShehaiOf(['辰', '戌'], plate, true, '干上', '支上', 'received'))
        .toMatchObject({ method: '复等', initial: '干上' })
      expect(resolveShehaiOf(['辰', '戌'], plate, false, '干上', '支上', 'received'))
        .toMatchObject({ method: '复等', initial: '支上' })
    })
  })

  describe('别责：阳日取合神寄宫上神，阴日取支三合顺行下一支', () => {
    it('阳日甲：甲己合、己寄未，取未宫天盘神', () => {
      const plate = plateWith({ 7: '酉' }) // 未宫天盘酉
      expect(biezeInitialOf('甲', '子', '干上', plate)).toBe('酉')
    })

    it('阴日：丑→巳、酉→丑、巳→酉、辰→申（顺行不是逆数）', () => {
      const plate = plateWith({})
      expect(biezeInitialOf('乙', '丑', '干上', plate)).toBe('巳')
      expect(biezeInitialOf('乙', '酉', '干上', plate)).toBe('丑')
      expect(biezeInitialOf('乙', '巳', '干上', plate)).toBe('酉')
      expect(biezeInitialOf('乙', '辰', '干上', plate)).toBe('申')
    })
  })

  it('返吟无克驿马：申子辰→寅、寅午戌→申、巳酉丑→亥、亥卯未→巳', () => {
    expect(fanyinYimaOf('申', '支上')).toBe('寅')
    expect(fanyinYimaOf('子', '支上')).toBe('寅')
    expect(fanyinYimaOf('寅', '支上')).toBe('申')
    expect(fanyinYimaOf('巳', '支上')).toBe('亥')
    expect(fanyinYimaOf('亥', '支上')).toBe('巳')
    expect(fanyinYimaOf('未', '支上')).toBe('巳')
  })

  it('集成：盘面不再出现「涉害简化」占位，细则课体如实具名', () => {
    const methods = new Set<string>()
    for (let m = 0; m < 12; m++) {
      for (const h of [0, 6, 12, 18]) {
        const p = liurenOf(new Date(2024, m, 15, h, 0, 0))
        methods.add(p.passMethod)
        expect(p.passMethod).not.toContain('涉害简化')
      }
    }
    // 至少覆盖一个比用/涉害系课体，避免空集假象
    expect([...methods].some(s => /比用|涉害|见机|察微|复等/.test(s))).toBe(true)
  })
})
