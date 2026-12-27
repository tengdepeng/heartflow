// ============================================================
// 阅览殿 · 阅读今日台（一屏收束入口）
// ------------------------------------------------------------
// 把散在各标签的「今天读什么 / 复习什么 / 沉淀了什么」聚成一份快照，
// 供今日台一屏呈现。纯函数部分零 IO、零 DOM，时间通过 now 注入便于单测；
// composable 部分只做「取现成数据 → 喂纯函数」，不新增算法。
//
// 沿用 Heartflow 自身路线：读完之后要沉淀成可回顾的知识。
// 因此快照里除阅读量外，还带摘录 / 年轮 / 待重逢三项沉淀指标。
// ============================================================

import { computed } from 'vue'
import type { Book, ReadingSession } from './types'
import { aggregateByDay, dayLevel } from './reading-calendar'
import { useReadingHall } from './hall'
import { useReadingInbox } from './inbox'
import { useReadingSrs } from './srs'
import { useReadingInsights } from './reading-insights'
import { readingPosition } from './shelf-organizer'

export interface IReadingTodayInput {
  sessions: ReadingSession[]
  books: Book[]
  inbox: { id: string; title: string; status: string }[]
  reviewQueue: { noteId: string; title: string; daysUntil: number }[]
  /** 今日新增摘录数 */
  quotesToday: number
  /** 知识年轮总数 */
  rings: number
  /** 连续阅读天数 */
  streak: number
  /** 平均阅读速度（页/分） */
  speed: number
  /** 当前时间，注入以便测试固定日期 */
  now?: Date
}

export interface ITodayWeekDay {
  key: string
  label: string
  minutes: number
  level: number
}

export interface IReadingTodaySnapshot {
  todayMinutes: number
  todayPages: number
  todaySessions: number
  streak: number
  speed: number
  currentBook: Book | null
  currentPercent: number
  /** 当前进度位置（与阅读器同口径：优先 lastPosition，段落索引） */
  currentPosition: number
  week: ITodayWeekDay[]
  pendingInbox: number
  dueReviews: number
  overdueReviews: number
  quotesToday: number
  rings: number
  totalBooks: number
  finishedBooks: number
}

/** 本地日期键（不用 UTC / toISOString，避免跨时区切错日） */
function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 把各簇现成数据聚成今日台快照 */
export function buildReadingToday(input: IReadingTodayInput): IReadingTodaySnapshot {
  const now = input.now ?? new Date()
  const todayKey = localDateKey(now)
  const sessions = input.sessions ?? []
  const books = input.books ?? []
  const queue = input.reviewQueue ?? []
  const byDay = aggregateByDay(sessions)
  const today = byDay.get(todayKey)

  const todays = sessions.filter(s => s.date === todayKey)
  const todayPages = todays.reduce(
    (sum, s) => sum + Math.max(0, (s.endPage ?? 0) - (s.startPage ?? 0)),
    0,
  )

  const week: ITodayWeekDay[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = localDateKey(d)
    const minutes = byDay.get(key)?.minutes ?? 0
    week.push({
      key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      minutes,
      level: dayLevel(minutes),
    })
  }

  // 在读优先取有续读位置的，其次任意在读
  const currentBook =
    books.find(b => b.status === 'reading' && (b.lastPosition ?? 0) > 0)
    ?? books.find(b => b.status === 'reading')
    ?? null
  const currentPosition = currentBook
    ? readingPosition(currentBook)
    : 0
  const currentPercent = currentBook && currentBook.totalPages > 0
    ? Math.max(0, Math.min(100, Math.round((currentPosition / currentBook.totalPages) * 100)))
    : 0

  return {
    todayMinutes: today?.minutes ?? 0,
    todayPages,
    todaySessions: today?.sessions ?? 0,
    streak: input.streak ?? 0,
    speed: input.speed ?? 0,
    currentBook,
    currentPosition,
    currentPercent,
    week,
    pendingInbox: (input.inbox ?? []).filter(i => i.status === 'pending').length,
    dueReviews: queue.length,
    overdueReviews: queue.filter(r => r.daysUntil < 0).length,
    quotesToday: input.quotesToday ?? 0,
    rings: input.rings ?? 0,
    totalBooks: books.length,
    finishedBooks: books.filter(b => b.status === 'finished').length,
  }
}

/** 从现成 composable 组装今日台快照（不新增存储、不新增算法） */
export function useReadingToday() {
  const hall = useReadingHall()
  const inbox = useReadingInbox()
  const srs = useReadingSrs()
  const insights = useReadingInsights()

  const snapshot = computed<IReadingTodaySnapshot>(() => {
    const todayKey = localDateKey(new Date())
    const books = hall.books.value
    return buildReadingToday({
      sessions: hall.sessions.value,
      books,
      inbox: inbox.inbox.value.map(i => ({ id: i.id, title: i.title, status: i.status })),
      reviewQueue: srs.reviewQueue.value.map(r => ({
        noteId: r.noteId, title: r.title, daysUntil: r.daysUntil,
      })),
      quotesToday: books.reduce(
        (sum, b) => sum + b.quotes.filter(q => (q.timestamp ?? '').startsWith(todayKey)).length,
        0,
      ),
      rings: srs.stats.value.total,
      streak: insights.analytics.value.streak,
      speed: insights.analytics.value.avgReadingSpeed,
    })
  })

  return { snapshot }
}
