// ============================================================
// 未完成回查单测（INCR-530）
// 覆盖 collectUnfinishedBlocks / replanSummary / nextDateKey：
// 未完成+已过期筛选、按开始时间升序、汇总三计数、跨天日键。
// ============================================================

import { describe, it, expect } from 'vitest'
import { collectUnfinishedBlocks, replanSummary, nextDateKey, END_OF_DAY_MIN } from '../replan'
import type { TimeBlock } from '../time-block'

function blk(partial: Partial<TimeBlock> & { id: string }): TimeBlock {
  return {
    date: '2026-10-07',
    startMin: 600,
    durationMin: 30,
    category: 'project',
    title: '块',
    taskId: null,
    done: false,
    ...partial,
  } as TimeBlock
}

describe('collectUnfinishedBlocks · 未完成+已过期筛选', () => {
  it('空输入返回空数组', () => {
    expect(collectUnfinishedBlocks([], '2026-10-07')).toEqual([])
  })

  it('只收集未完成（done 的排除）', () => {
    const blocks = [
      blk({ id: 'a', done: false }),
      blk({ id: 'b', done: true }),
    ]
    const items = collectUnfinishedBlocks(blocks, '2026-10-07')
    expect(items.length).toBe(1)
    expect(items[0].block.id).toBe('a')
  })

  it('只收集该日期（其它日排除）', () => {
    const blocks = [
      blk({ id: 'a', date: '2026-10-07' }),
      blk({ id: 'b', date: '2026-10-08' }),
    ]
    const items = collectUnfinishedBlocks(blocks, '2026-10-07')
    expect(items.length).toBe(1)
    expect(items[0].block.id).toBe('a')
  })

  it('nowMin 之后开始的块不算「已过期」', () => {
    const blocks = [
      blk({ id: 'early', startMin: 600 }), // 早于 nowMin=700
      blk({ id: 'late', startMin: 800 }), // 晚于 nowMin=700
    ]
    const items = collectUnfinishedBlocks(blocks, '2026-10-07', 700)
    expect(items.length).toBe(1)
    expect(items[0].block.id).toBe('early')
  })

  it('日终口径（END_OF_DAY_MIN）收集当天全部未完成块', () => {
    const blocks = [
      blk({ id: 'a', startMin: 60 }),  // 01:00
      blk({ id: 'b', startMin: 1400 }), // 23:20
    ]
    expect(collectUnfinishedBlocks(blocks, '2026-10-07', END_OF_DAY_MIN).length).toBe(2)
  })

  it('按开始时间升序', () => {
    const blocks = [
      blk({ id: 'c', startMin: 900 }),
      blk({ id: 'a', startMin: 500 }),
      blk({ id: 'b', startMin: 700 }),
    ]
    const items = collectUnfinishedBlocks(blocks, '2026-10-07')
    expect(items.map(i => i.block.startMin)).toEqual([500, 700, 900])
  })

  it('taskId 映射到 item.hasTask', () => {
    const blocks = [
      blk({ id: 'linked', taskId: 't1' }),
      blk({ id: 'manual', taskId: null }),
    ]
    const items = collectUnfinishedBlocks(blocks, '2026-10-07')
    const linked = items.find(i => i.block.id === 'linked')!
    const manual = items.find(i => i.block.id === 'manual')!
    expect(linked.hasTask).toBe(true)
    expect(linked.taskId).toBe('t1')
    expect(manual.hasTask).toBe(false)
    expect(manual.taskId).toBeNull()
  })
})

describe('replanSummary · 汇总', () => {
  it('全部已完成 → calm=true', () => {
    const blocks = [blk({ id: 'a', done: true })]
    const s = replanSummary(blocks, '2026-10-07')
    expect(s.calm).toBe(true)
    expect(s.unfinishedCount).toBe(0)
  })

  it('汇总未完成数/总时长/关联待办数', () => {
    const blocks = [
      blk({ id: 'a', durationMin: 30, taskId: 't1' }),
      blk({ id: 'b', durationMin: 45, taskId: null }),
      blk({ id: 'c', durationMin: 60, taskId: 't2' }),
    ]
    const s = replanSummary(blocks, '2026-10-07')
    expect(s.unfinishedCount).toBe(3)
    expect(s.unfinishedMin).toBe(135) // 30+45+60
    expect(s.linkedTaskCount).toBe(2) // t1,t2
    expect(s.totalBlocks).toBe(3)
    expect(s.calm).toBe(false)
  })

  it('已完成块计入 totalBlocks 但不计入未完成', () => {
    const blocks = [blk({ id: 'a', done: true }), blk({ id: 'b', done: false })]
    const s = replanSummary(blocks, '2026-10-07')
    expect(s.totalBlocks).toBe(2)
    expect(s.unfinishedCount).toBe(1)
  })
})

describe('nextDateKey · 跨天日键', () => {
  it('普通跨天', () => {
    expect(nextDateKey('2026-10-07')).toBe('2026-10-08')
  })

  it('月末跨月', () => {
    expect(nextDateKey('2026-10-31')).toBe('2026-11-01')
  })

  it('年末跨年', () => {
    expect(nextDateKey('2026-12-31')).toBe('2027-01-01')
  })
})