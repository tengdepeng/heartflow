// 奇门排盘引擎单测：结构完整性 + 八门八神无重复 + 值符值使落盘 + 纯本地确定性
import { describe, it, expect } from 'vitest'
import { qimenOf, BRANCH_PALACE } from '../qimen'

describe('奇门遁甲排盘（qimenOf）', () => {
  const samples = [
    new Date(2026, 0, 15, 8, 30),   // 小寒 · 冬 · 辰时
    new Date(2026, 3, 20, 14, 10),  // 春分 · 春 · 未时
    new Date(2026, 6, 22, 19, 45),  // 大暑 · 夏 · 戌时
    new Date(2026, 10, 26, 11, 5),  // 小雪 · 冬 · 午时
    new Date(2026, 4, 6, 15, 30),   // 立夏 · 申时（寄坤二，守门样本）
    new Date(2026, 4, 6, 22, 10),   // 立夏 · 亥时（寄乾六，守门样本）
  ]

  it('九宫齐全：9 格、每格有干支与九星', () => {
    for (const d of samples) {
      const c = qimenOf(d)
      expect(c.cells).toHaveLength(9)
      expect(c.cells.map((x) => x.n).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
      for (const cell of c.cells) {
        expect(cell.earthStem).toBeTruthy()
        expect(cell.heavenStem).toBeTruthy()
        expect(cell.star).toBeTruthy()
      }
    }
  })

  it('地盘九干不重不漏（三奇六仪各一次）', () => {
    const c = qimenOf(samples[0]!)
    const stems = c.cells.map((x) => x.earthStem).sort()
    expect(stems).toEqual(['丁', '乙', '丙', '戊', '己', '庚', '壬', '癸', '辛'].sort())
  })

  it('八门八神各占八宫、互不重复，中宫无门无神', () => {
    for (const d of samples) {
      const c = qimenOf(d)
      const gates = c.cells.filter((x) => x.n !== 5).map((x) => x.gate)
      const gods = c.cells.filter((x) => x.n !== 5).map((x) => x.god)
      expect(gates).toHaveLength(8)
      expect(new Set(gates).size).toBe(8)
      expect(new Set(gods).size).toBe(8)
      expect(gates).toContain(c.zhiShi)
      const middle = c.cells.find((x) => x.n === 5)!
      expect(middle.gate).toBeNull()
      expect(middle.god).toBeNull()
    }
  })

  it('值符星必落盘中，且与时干宫值符一致', () => {
    for (const d of samples) {
      const c = qimenOf(d)
      const stars = c.cells.map((x) => x.star)
      expect(stars).toContain(c.zhiFu)
    }
  })

  it('阴阳遁依节气分界：大暑为阴遁、小寒为阳遁', () => {
    expect(qimenOf(samples[0]!).mode).toBe('阳遁')
    expect(qimenOf(samples[2]!).mode).toBe('阴遁')
  })

  it('局数落在 1-10，三元标记合法', () => {
    for (const d of samples) {
      const c = qimenOf(d)
      expect(c.ju).toBeGreaterThanOrEqual(1)
      expect(c.ju).toBeLessThanOrEqual(10)
      expect(['上元', '中元', '下元']).toContain(c.yuan)
    }
  })

  it('确定性：同一时刻两次排盘逐字段一致', () => {
    const a = qimenOf(samples[1]!)
    const b = qimenOf(samples[1]!)
    expect(a).toEqual(b)
  })

  it('口径如实标注（拆补法/中宫寄坤/不作吉凶判断）', () => {
    const notes = qimenOf(samples[0]!).notes.join('')
    expect(notes).toContain('拆补法')
    expect(notes).toContain('寄坤')
    expect(notes).toContain('不作吉凶判断')
  })

  it('地支寄宫走正统口径：未申同坤二、戌亥同乾六', () => {
    expect(BRANCH_PALACE.子).toBe(1)
    expect(BRANCH_PALACE.未).toBe(2)
    expect(BRANCH_PALACE.申).toBe(2)
    expect(BRANCH_PALACE.午).toBe(9)
    expect(BRANCH_PALACE.酉).toBe(7)
    expect(BRANCH_PALACE.戌).toBe(6)
    expect(BRANCH_PALACE.亥).toBe(6)
  })

  it('值使门必落时支寄宫（含申时坤二、亥时乾六守门样本）', () => {
    for (const d of samples) {
      const c = qimenOf(d)
      const branch = c.hourGanzhi[1] ?? '子'
      const target = BRANCH_PALACE[branch] ?? 1
      expect(c.cells.find((x) => x.n === target)?.gate).toBe(c.zhiShi)
    }
  })

  it('九宫带洛书方位坐标：4-9-2 / 3-5-7 / 8-1-6', () => {
    const cells = qimenOf(samples[0]!).cells
    const at = (row: number, col: number) => cells.find((x) => x.row === row && x.col === col)?.n
    expect([at(1, 1), at(1, 2), at(1, 3)]).toEqual([4, 9, 2])
    expect([at(2, 1), at(2, 2), at(2, 3)]).toEqual([3, 5, 7])
    expect([at(3, 1), at(3, 2), at(3, 3)]).toEqual([8, 1, 6])
    expect(new Set(cells.map((x) => `${x.row}-${x.col}`)).size).toBe(9)
  })
})
