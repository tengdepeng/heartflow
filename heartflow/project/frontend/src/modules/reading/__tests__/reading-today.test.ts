import { describe, expect, it } from 'vitest'
import { buildReadingToday, type IReadingTodayInput } from '../reading-today'
import type { Book, ReadingSession } from '../types'

// 本地时间固定，避开时区跨日
const NOW = new Date(2026, 11, 15, 10, 0, 0) // 2026-12-15

function session(date: string, duration: number, startPage = 0, endPage = 10): ReadingSession {
  return {
    id: `s-${date}-${duration}-${startPage}`,
    bookId: 'b1', startPage, endPage, duration,
    date, timestamp: `${date}T10:00:00`,
  }
}

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'b1', title: '三体', author: '刘慈欣', totalPages: 300, currentPage: 75,
    status: 'reading', tags: [], quotes: [], totalReadingTime: 0,
    ...overrides,
  }
}

function input(overrides: Partial<IReadingTodayInput> = {}): IReadingTodayInput {
  return {
    sessions: [], books: [], inbox: [], reviewQueue: [],
    quotesToday: 0, rings: 0, streak: 0, speed: 0,
    now: NOW,
    ...overrides,
  }
}

describe('buildReadingToday 阅读今日台聚合', () => {
  it('空输入给出全零快照与 7 天热力位', () => {
    const s = buildReadingToday(input())
    expect(s.todayMinutes).toBe(0)
    expect(s.todayPages).toBe(0)
    expect(s.todaySessions).toBe(0)
    expect(s.currentBook).toBeNull()
    expect(s.week).toHaveLength(7)
    expect(s.week.every(d => d.minutes === 0 && d.level === 0)).toBe(true)
    expect(s.week[6].key).toBe('2026-12-15')
  })

  it('今日会话聚合分钟/页数/次数', () => {
    const s = buildReadingToday(input({
      sessions: [
        session('2026-12-15', 20, 10, 30),
        session('2026-12-15', 10, 30, 35),
        session('2026-12-14', 60, 0, 50),
      ],
    }))
    expect(s.todayMinutes).toBe(30)
    expect(s.todayPages).toBe(25)
    expect(s.todaySessions).toBe(2)
    // 昨天只进近 7 天热力，不进今日数
    expect(s.week[5].minutes).toBe(60)
    expect(s.week[5].level).toBeGreaterThan(0)
    expect(s.week[6].minutes).toBe(30)
  })

  it('近 7 天跨越月份边界仍按本地日期连续', () => {
    const s = buildReadingToday(input({ now: new Date(2026, 0, 1, 9, 0, 0) }))
    expect(s.week[0].key).toBe('2025-12-26')
    expect(s.week[6].key).toBe('2026-01-01')
    expect(s.week[6].label).toBe('1/1')
  })

  it('正在读优先取有续读位置的书，并算进度百分比', () => {
    const s = buildReadingToday(input({
      books: [
        book({ id: 'b0', title: '刚开的书', lastPosition: 0 }),
        book({ id: 'b1', title: '续读中的书', lastPosition: 12, currentPage: 150 }),
        book({ id: 'b2', title: '已读完', status: 'finished' }),
      ],
    }))
    expect(s.currentBook?.title).toBe('续读中的书')
    expect(s.currentPosition).toBe(12)
    expect(s.currentPercent).toBe(4)
    expect(s.finishedBooks).toBe(1)
    expect(s.totalBooks).toBe(3)
  })

  it('没有在读的书时 currentBook 为 null，进度为 0', () => {
    const s = buildReadingToday(input({ books: [book({ status: 'want_to_read' })] }))
    expect(s.currentBook).toBeNull()
    expect(s.currentPercent).toBe(0)
  })

  it('待读箱/复习队列/逾期分别计数', () => {
    const s = buildReadingToday(input({
      inbox: [
        { id: 'i1', title: 'A', status: 'pending' },
        { id: 'i2', title: 'B', status: 'pending' },
        { id: 'i3', title: 'C', status: 'read' },
      ],
      reviewQueue: [
        { noteId: 'n1', title: '今日到期', daysUntil: 0 },
        { noteId: 'n2', title: '昨天逾期', daysUntil: -1 },
        { noteId: 'n3', title: '未来', daysUntil: 5 },
      ],
    }))
    expect(s.pendingInbox).toBe(2)
    expect(s.dueReviews).toBe(3)
    expect(s.overdueReviews).toBe(1)
  })

  it('沉淀指标与 streak/速度透传，零行为变化', () => {
    const s = buildReadingToday(input({
      quotesToday: 3, rings: 12, streak: 7, speed: 2.5,
    }))
    expect(s.quotesToday).toBe(3)
    expect(s.rings).toBe(12)
    expect(s.streak).toBe(7)
    expect(s.speed).toBe(2.5)
  })
})
