// ============================================================
// 房间活跃度组合式
// 提供「今日」粒度的房间记忆流数据：今天在每个房间记了几条、今天专注了几次。
// 数据源优先走 dashboard engine，降级手写 storage（与 Home.vue 同策略）。
// ============================================================

import { computed, watch } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { getTodayCard, invalidateDashboard } from '../../engine/dashboard'

function isToday(iso: string | null | undefined): boolean {
  if (!iso) return false
  return getLocalDateKey(new Date(iso)) === getLocalDateKey()
}

export function useRoomActivity() {
  // storage 变更 → 失效 dashboard 缓存（与 Home.vue 同策略）
  // 注意：watch 放函数内而非模块顶层，避免 vi.mock hoist 顺序问题
  watch(() => storage.getSessions().length, () => invalidateDashboard())

  /** 今日每房间记录数（排除归档/软删） */
  const notesTodayByRoom = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const n of storage.getNotes() ?? []) {
      if (n.archived || n.deletedAt) continue
      if (!n.roomId) continue
      if (!(isToday(n.createdAt) || isToday(n.updatedAt))) continue
      map[n.roomId] = (map[n.roomId] ?? 0) + 1
    }
    return map
  })

  /** 今日专注次数 — 优先 dashboard engine，降级手写 storage */
  const todayFocusCount = computed<number>(() => {
    try {
      const card = getTodayCard()
      if (card.focus.sessionCount > 0) return card.focus.sessionCount
    } catch { /* fallback */ }
    return (storage.getSessions() ?? []).filter(
      (s) => s.status === 'completed' && isToday(s.completedAt),
    ).length
  })

  function roomNotesToday(roomId: string): number {
    return notesTodayByRoom.value[roomId] ?? 0
  }

  return { notesTodayByRoom, todayFocusCount, roomNotesToday }
}
