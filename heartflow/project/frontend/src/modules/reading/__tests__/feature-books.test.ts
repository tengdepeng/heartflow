import { describe, it, expect } from 'vitest'
import {
  FEATURE_BOOKS,
  featureBookStats,
  chaptersOf,
  priorityOf,
} from '../feature-books'

describe('阅览殿功能书目录', () => {
  it('包含 19 本书、110 个章节', () => {
    const stats = featureBookStats()
    expect(stats.books).toBe(19)
    expect(stats.chapters).toBe(110)
    expect(stats.photoBooks).toBe(10)
    expect(stats.tcmBooks).toBe(9)
  })

  it('章节编号唯一且优先级统计自洽', () => {
    const ids = FEATURE_BOOKS.flatMap(b => b.chapters.map(c => c.id))
    expect(new Set(ids).size).toBe(ids.length)
    const stats = featureBookStats()
    const sum = Object.values(stats.byPriority).reduce((a, b) => a + b, 0)
    expect(sum).toBe(stats.chapters)
  })

  it('P0 章节包含备份完整性与四诊 P2 三项', () => {
    expect(priorityOf('G1')).toBe('P0')
    expect(priorityOf('H4')).toBe('P0')
    expect(priorityOf('T1-7')).toBe('P0')
    expect(priorityOf('T1-8')).toBe('P0')
    expect(priorityOf('T1-9')).toBe('P0')
  })

  it('未知书与未知编号安全降级', () => {
    expect(chaptersOf('not-a-book')).toEqual([])
    expect(priorityOf('Z9')).toBeUndefined()
  })

  it('相册章节落逐日心锚，中医章节落藏象阁', () => {
    const photo = FEATURE_BOOKS.find(b => b.id === 'photo-A')!
    const tcm = FEATURE_BOOKS.find(b => b.id === 'tcm-T1')!
    expect(photo.chapters.every(c => c.room === 'anchor')).toBe(true)
    expect(tcm.chapters.every(c => c.room === 'body-wisdom')).toBe(true)
  })
})
