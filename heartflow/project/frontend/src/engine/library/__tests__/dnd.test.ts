import { describe, it, expect } from 'vitest'
import { moveItem, toOrderedIds, canMoveUp, canMoveDown } from '../dnd'

describe('dnd 拖拽纯逻辑', () => {
  it('moveItem 重排且保持原数组不可变', () => {
    const a = [1, 2, 3, 4]
    const b = moveItem(a, 0, 2)
    expect(b).toEqual([2, 3, 1, 4])
    // 原数组不被修改
    expect(a).toEqual([1, 2, 3, 4])
  })

  it('moveItem 越界返回原数组拷贝', () => {
    expect(moveItem([1, 2, 3], 0, 10)).toEqual([1, 2, 3])
    expect(moveItem([1, 2, 3], 5, 0)).toEqual([1, 2, 3])
  })

  it('moveItem 相同下标返回拷贝', () => {
    const a = [1, 2, 3]
    expect(moveItem(a, 1, 1)).toEqual([1, 2, 3])
    expect(a).toEqual([1, 2, 3])
  })

  it('moveItem 移到末尾', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
  })

  it('toOrderedIds 抽取 id 列表', () => {
    expect(toOrderedIds([{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toEqual(['a', 'b', 'c'])
    expect(toOrderedIds([])).toEqual([])
  })

  it('canMoveUp 边界', () => {
    expect(canMoveUp(0)).toBe(false)
    expect(canMoveUp(1)).toBe(true)
    expect(canMoveUp(3)).toBe(true)
  })

  it('canMoveDown 边界', () => {
    expect(canMoveDown(2, 3)).toBe(false) // 末位不可下移
    expect(canMoveDown(1, 3)).toBe(true)
    expect(canMoveDown(-1, 3)).toBe(false)
    expect(canMoveDown(0, 0)).toBe(false)
  })
})
