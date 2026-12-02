// 幕僚状态：面板开关、今日专注分布、定音锤进度与切房
import { computed, ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import { storage } from '../../engine/storage'
import { HOME_ROOMS } from '../../modules/home/rooms'

export interface ICompanionStatusAdvisor {
  onTap: () => void
  getQuickStats: () => { focusCount: number; pendingAnchors: number; emotionCount: number; noteCount: number }
  getAllDingyinProgress: (scope: string) => Record<string, { current: number; next: number; progress: number }>
}

export interface ICompanionStatusDeps {
  advisor: ICompanionStatusAdvisor
  activeRoomId: () => string
  emit: (e: 'update:activeRoomId', id: string) => void
}

export function useCompanionStatus(deps: ICompanionStatusDeps) {
  const showDialogue = ref(false)
  const showInfoSheet = ref(false)
  function toggleInfoSheet() { showInfoSheet.value = !showInfoSheet.value }

  const stats = computed(() => deps.advisor.getQuickStats())

  /** M6：今日专注时段分布（晨/午/昼/暮/夜），供长按面板迷你时间轴 */
  const focusTimeline = computed(() => {
    void showInfoSheet.value // 依赖面板开关，确保每次打开时重读最新专注数据
    const today = getLocalDateKey()
    const buckets: { label: string; test: (h: number) => boolean }[] = [
      { label: '晨', test: (h) => h >= 5 && h < 12 },
      { label: '午', test: (h) => h >= 12 && h < 14 },
      { label: '昼', test: (h) => h >= 14 && h < 18 },
      { label: '暮', test: (h) => h >= 18 && h < 22 },
      { label: '夜', test: (h) => h >= 22 || h < 5 },
    ]
    const counts = buckets.map(() => 0)
    for (const s of storage.getSessions()) {
      if (s.status !== 'completed' || !s.completedAt) continue
      if (getLocalDateKey(new Date(s.completedAt)) !== today) continue
      const h = new Date(s.completedAt).getHours()
      const bi = buckets.findIndex((b) => b.test(h))
      if (bi >= 0) counts[bi]++
    }
    const max = Math.max(1, ...counts)
    return buckets.map((b, i) => ({ label: b.label, count: counts[i], ratio: counts[i] / max }))
  })

  /** 时间轴无障碍摘要（供 role=img 的 aria-label） */
  const timelineAria = computed(() =>
    '今日专注时段分布：' + focusTimeline.value.map((b) => `${b.label} ${b.count} 次`).join('，'),
  )

  /** M6：当前房间今日记录数（仅嵌入且有 activeRoomId 时显示） */
  const roomNoteCount = computed<number | null>(() => {
    const roomId = deps.activeRoomId()
    if (!roomId) return null
    const today = getLocalDateKey()
    return storage.getNotes().filter((n) =>
      n.roomId === roomId &&
      !n.archived &&
      !n.deletedAt &&
      (getLocalDateKey(new Date(n.createdAt)) === today ||
       (n.updatedAt != null && getLocalDateKey(new Date(n.updatedAt)) === today)),
    ).length
  })

  const now = new Date()
  const hour = now.getHours()

  /** 光球状态：根据时段变换颜色 */
  const orbState = computed(() => {
    if (hour >= 5 && hour < 8) return 'orb-dawn'
    if (hour >= 8 && hour < 17) return 'orb-day'
    if (hour >= 17 && hour < 20) return 'orb-dusk'
    return 'orb-night'
  })

  /** 定音锤进度列表 */
  const dingyinProgressList = computed(() => {
    const p = deps.advisor.getAllDingyinProgress('default')
    return [
      { label: '专注', ...p.focus_complete },
      { label: '情绪', ...p.emotion_logged },
      { label: '笔记', ...p.note_created },
    ]
  })

  function toggleDialogue() {
    showDialogue.value = !showDialogue.value
    if (showDialogue.value) {
      showInfoSheet.value = false
      deps.advisor.onTap()
    }
  }

  /** 切房间：在当前家房间列表中循环；dir=1 下一间，dir=-1 上一间。向上转发新 id */
  function switchRoom(dir: 1 | -1 = 1) {
    if (!HOME_ROOMS.length) return
    const idx = HOME_ROOMS.findIndex((r) => r.id === deps.activeRoomId())
    const base = idx < 0 ? 0 : idx
    const next = HOME_ROOMS[(base + dir + HOME_ROOMS.length) % HOME_ROOMS.length]
    deps.emit('update:activeRoomId', next.id)
  }

  return {
    showDialogue, showInfoSheet, toggleInfoSheet,
    stats, focusTimeline, timelineAria, roomNoteCount, orbState, dingyinProgressList,
    toggleDialogue, switchRoom,
  }
}
