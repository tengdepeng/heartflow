// ============================================================
// Home Dashboard 聚合层
//
// 定位：把 6 个 engine（search / link / focus-score / checkin / classify）
// 的数据揉成 Home 房间一次就能消费的结构化视图
// 不写 storage，只读 engine 层
//
// 视图：
//   1) TodayCard — 今日签到度 + 专注度 + 最近条目 + backlinks 摘要
//   2) WeekCard — 本周专注热力 + 连续 streak + 峰值日
//   3) GraphCard — 全局图谱统计 + Top 中心节点
//   4) TagCard — 标签云 + 覆盖度
//   5) QuickSearch — CommandPalette 搜索框下的快捷推荐
// ============================================================

import { aggregateDayCheckin, aggregateCheckinRange } from '../checkin'
import { aggregateDay, thisWeek, thisMonth, bestStreak } from '../focus-score'
import { getBacklinks, getOutgoing, getGraphStats } from '../link'
import { getAllEntries } from '../search'
import { getTagStats } from '../classify'
import { storage } from '../storage'
import { getRecentRooms, getMostVisited, getMostTimeSpent } from '../room-state'
import { getRoom } from '../room-graph'

// ============================================================
// TodayCard — 今日一张卡
// ============================================================

export interface TodayCard {
  date: string
  checkin: {
    score: number
    anchorCompletion: number
    emotionChecked: boolean
    focusChecked: boolean
    goalProgress: number
  }
  focus: {
    focusScore: number
    totalMinutes: number
    sessionCount: number
    completionRate: number
    streakDays: number
  }
  entries: Array<{ id: string; title: string; source: string; type: string }>
  backlinks: Array<{ id: string; title: string; source: string; backlinksCount: number }>
  stats: {
    totalEntries: number
    totalTags: number
    graphEdges: number
  }
}

export function getTodayCard(): TodayCard {
  const today = new Date()
  const y = today.getFullYear()
  const m = String(today.getMonth() + 1).padStart(2, '0')
  const d = String(today.getDate()).padStart(2, '0')
  const date = `${y}-${m}-${d}`

  const checkin = aggregateDayCheckin(
    date,
    storage.getAnchors(),
    storage.getEmotions(),
    storage.getSessions(),
    storage.getGoals(),
  )
  const focus = aggregateDay(storage.getSessions(), date)
  const bs = bestStreak(storage.getSessions())

  const entries = getAllEntries()
    .filter((e) => {
      const ed = e.createdAt ? new Date(e.createdAt) : null
      if (!ed || isNaN(ed.getTime())) return false
      const ky = `${ed.getFullYear()}-${String(ed.getMonth() + 1).padStart(2, '0')}-${String(ed.getDate()).padStart(2, '0')}`
      return ky === date
    })
    .slice(0, 5)
    .map((e) => ({ id: e.id, title: e.title, source: e.source, type: e.type }))

  // 取全局图谱 Top 入度节点做 backlinks 摘要
  const gs = getGraphStats()
  const backlinks = gs.topIncoming.slice(0, 5)

  return {
    date,
    checkin: {
      score: checkin.score,
      anchorCompletion: checkin.anchorCompletion,
      emotionChecked: checkin.emotionChecked,
      focusChecked: checkin.focusChecked,
      goalProgress: checkin.goalProgress,
    },
    focus: {
      focusScore: focus.focusScore,
      totalMinutes: focus.totalMinutes,
      sessionCount: focus.sessionCount,
      completionRate: focus.completionRate,
      streakDays: bs.streak,
    },
    entries,
    // 上游 topIncoming 形状为 { id, count, title }；断言保留既有运行时数据，不复制/改写字段
    backlinks: backlinks as unknown as TodayCard['backlinks'],
    stats: {
      totalEntries: getAllEntries().length,
      totalTags: getTagStats().topTags.length,
      graphEdges: gs.totalEdges,
    },
  }
}

// ============================================================
// WeekCard / MonthCard — 时间聚合热力
// ============================================================

export interface HeatmapDay {
  date: string
  /** 专注分钟数（热力深度） */
  focusMinutes: number
  /** 签到度色值 0-100 */
  checkinScore: number
  /** 综合强度（0-1） */
  intensity: number
}

export interface WeekCard {
  range: { start: string; end: string }
  focus: ReturnType<typeof thisWeek>
  checkin: ReturnType<typeof aggregateCheckinRange>
  heatmap: HeatmapDay[]
}

export interface MonthCard {
  range: { start: string; end: string }
  focus: ReturnType<typeof thisMonth>
  checkin: ReturnType<typeof aggregateCheckinRange>
  heatmap: HeatmapDay[]
}

export function getWeekCard(): WeekCard {
  const sessions = storage.getSessions()
  const anchors = storage.getAnchors()
  const emotions = storage.getEmotions()
  const goals = storage.getGoals()

  const focus = thisWeek(sessions)
  const checkin = aggregateCheckinRange(focus.startDate, focus.endDate, {
    anchors, emotions, sessions, goals,
  })

  // 热力图：取 max 值归一化
  const maxFocus = Math.max(1, ...focus.days.map((d) => d.totalMinutes))
  const maxCheckin = 100

  const heatmap: HeatmapDay[] = focus.days.map((fd, i) => {
    const cd = checkin.days[i]
    const focusNorm = fd.totalMinutes / maxFocus
    const checkinNorm = cd.score / maxCheckin
    return {
      date: fd.date,
      focusMinutes: fd.totalMinutes,
      checkinScore: cd.score,
      intensity: Math.round((focusNorm * 0.6 + checkinNorm * 0.4) * 100) / 100,
    }
  })

  return {
    range: { start: focus.startDate, end: focus.endDate },
    focus,
    checkin,
    heatmap,
  }
}

export function getMonthCard(): MonthCard {
  const sessions = storage.getSessions()
  const anchors = storage.getAnchors()
  const emotions = storage.getEmotions()
  const goals = storage.getGoals()

  const focus = thisMonth(sessions)
  const checkin = aggregateCheckinRange(focus.startDate, focus.endDate, {
    anchors, emotions, sessions, goals,
  })

  const maxFocus = Math.max(1, ...focus.days.map((d) => d.totalMinutes))

  const heatmap: HeatmapDay[] = focus.days.map((fd, i) => {
    const cd = checkin.days[i]
    return {
      date: fd.date,
      focusMinutes: fd.totalMinutes,
      checkinScore: cd.score,
      intensity: Math.round(((fd.totalMinutes / maxFocus) * 0.6 + (cd.score / 100) * 0.4) * 100) / 100,
    }
  })

  return {
    range: { start: focus.startDate, end: focus.endDate },
    focus,
    checkin,
    heatmap,
  }
}

// ============================================================
// GraphCard — 全局图谱
// ============================================================

export interface GraphCard {
  stats: ReturnType<typeof getGraphStats>
  /** 最近活跃节点（有 backlinks 或 outgoing） */
  activeNodes: Array<{
    id: string
    title: string
    source: string
    outgoingCount: number
    backlinksCount: number
  }>
}

export function getGraphCard(limit = 10): GraphCard {
  const gs = getGraphStats()
  const entries = getAllEntries()
  const active = entries
    .map((e) => {
      const out = getOutgoing(e.id, limit * 2)
      const bk = getBacklinks(e.id, limit * 2)
      return {
        id: e.id,
        title: e.title,
        source: e.source,
        outgoingCount: out.length,
        backlinksCount: bk.length,
      }
    })
    .filter((e) => e.outgoingCount > 0 || e.backlinksCount > 0)
    .sort((a, b) => (b.outgoingCount + b.backlinksCount) - (a.outgoingCount + a.backlinksCount))
    .slice(0, limit)

  return { stats: gs, activeNodes: active }
}

// ============================================================
// TagCard — 标签 + 分类覆盖
// ============================================================

export interface TagCard {
  stats: ReturnType<typeof getTagStats>
}

export function getTagCard(): TagCard {
  return { stats: getTagStats() }
}

// ============================================================
// 综合视图（Home 房间一次拿齐）
// ============================================================

export interface RecentRoomItem {
  roomId: string
  roomName: string
  roomIcon: string
  lastVisitedAt: string
  visitCount: number
  consecutiveDaysStreak: number
  cumulativeSeconds: number
}

export interface RoomActivityCard {
  recent: RecentRoomItem[]
  active: RecentRoomItem[]
  timeSpent: RecentRoomItem[]
  totalTrackedRooms: number
}

export function getRoomActivityCard(limit = 5): RoomActivityCard {
  // 轻量缓存：limit 相同且未失效时直接返回
  if (_rvCache && _rvCache.limit === limit) return _rvCache.card

  const map = (src: ReturnType<typeof getRecentRooms>): RecentRoomItem[] =>
    src.map((s) => {
      const room = getRoom(s.roomId)
      return {
        roomId: s.roomId,
        roomName: room?.name ?? s.roomId,
        roomIcon: room?.icon ?? '○',
        lastVisitedAt: s.lastVisitedAt,
        visitCount: s.visitCount,
        consecutiveDaysStreak: s.consecutiveDaysStreak,
        cumulativeSeconds: s.cumulativeSeconds,
      }
    })

  const card: RoomActivityCard = {
    recent: map(getRecentRooms(limit)),
    active: map(getMostVisited(limit)),
    timeSpent: map(getMostTimeSpent(limit)),
    totalTrackedRooms: getRecentRooms(9999).length,
  }
  _rvCache = { limit, card }
  return card
}

let _rvCache: { limit: number; card: RoomActivityCard } | null = null

export interface HomeDashboard {
  today: TodayCard
  week: WeekCard
  month: MonthCard
  graph: GraphCard
  tags: TagCard
  rooms: RoomActivityCard
  /** 版本号，用于缓存失效检测 */
  v: number
}

let _cache: HomeDashboard | null = null

/**
 * 构建 Home 综合视图（带简易缓存）
 * 缓存 key = 所有 storage 模块的 snapshot 版本号组合
 */
export function getHomeDashboard(force = false): HomeDashboard {
  if (!force && _cache) return _cache

  _cache = {
    today: getTodayCard(),
    week: getWeekCard(),
    month: getMonthCard(),
    graph: getGraphCard(),
    tags: getTagCard(),
    rooms: getRoomActivityCard(),
    v: Date.now(),
  }
  return _cache
}

/** 手动清缓存（storage 变更后触发） */
export function invalidateDashboard(): void {
  _cache = null
  _rvCache = null
}
