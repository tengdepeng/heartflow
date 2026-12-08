// 幕僚形象 · 网格裁格纯函数单测
// 锁定：六表情坐标唯一且两两不同、裁切百分比正确、脏输入不炸。
import { describe, expect, it } from 'vitest'
import {
  EXPRESSION_CELL,
  EXPRESSION_COLS,
  EXPRESSION_ROWS,
  cellBackground,
  expressionBackground,
  formBackground,
  formIndexFor,
} from '../face-grid'
import { COMPANION_TEMPERAMENTS } from '../companion-moods'

describe('face-grid · 六表情网格', () => {
  it('六种性格各有唯一格位，无撞格、无越界', () => {
    const cells = Object.values(EXPRESSION_CELL)
    expect(cells).toHaveLength(6)
    const keys = cells.map((c) => `${c.x},${c.y}`)
    expect(new Set(keys).size).toBe(6)
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.x).toBeLessThan(EXPRESSION_COLS)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeLessThan(EXPRESSION_ROWS)
    }
  })

  it('气质选择器的六档与表情格位一一对应', () => {
    const ids = COMPANION_TEMPERAMENTS.map((t) => t.id)
    expect(new Set(ids).size).toBe(6)
    for (const id of ids) expect(EXPRESSION_CELL[id]).toBeDefined()
  })

  it('2 列 3 行裁切百分比：左上 0%/0%，右下 100%/100%', () => {
    expect(cellBackground(0, 0, 2, 3)).toEqual({
      backgroundSize: '200% 300%',
      backgroundPosition: '0% 0%',
    })
    expect(cellBackground(1, 2, 2, 3)).toEqual({
      backgroundSize: '200% 300%',
      backgroundPosition: '100% 100%',
    })
    // 中行 = 50%
    expect(cellBackground(0, 1, 2, 3).backgroundPosition).toBe('0% 50%')
  })

  it('每种性格的裁切样式实际生效且互不相同', () => {
    const styles = COMPANION_TEMPERAMENTS.map((t) => expressionBackground(t.id).backgroundPosition)
    expect(new Set(styles).size).toBe(6)
  })
})

describe('face-grid · 六形态网格', () => {
  it('3 列 2 行：0..5 覆盖全部格位，无重复', () => {
    const positions = Array.from({ length: 6 }, (_, i) => formBackground(i).backgroundPosition)
    expect(new Set(positions).size).toBe(6)
    expect(formBackground(0)).toEqual({
      backgroundSize: '300% 200%',
      backgroundPosition: '0% 0%',
    })
    expect(formBackground(5).backgroundPosition).toBe('100% 100%')
  })

  it('脏序号（负数/小数/超大）安全回落到首格，不产生 NaN', () => {
    for (const bad of [-1, 1.5, 999]) {
      const s = formBackground(bad)
      expect(s.backgroundPosition).not.toContain('NaN')
      expect(s.backgroundPosition).toBe('0% 0%')
    }
  })

  it('形态枚举映射到真实缩略图格：人形/动物/琉璃球各不相同', () => {
    const indices = [formIndexFor('sprite'), formIndexFor('beast'), formIndexFor('wisp')]
    expect(indices).toEqual([0, 1, 5])
    expect(new Set(indices).size).toBe(3)
    // 映射结果必须落在合法格位内
    for (const i of indices) expect(formBackground(i).backgroundPosition).toBeTruthy()
  })
})
