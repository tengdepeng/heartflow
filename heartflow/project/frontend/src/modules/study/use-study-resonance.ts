import { computed, onMounted, watch, type Ref } from 'vue'
import { useRoomResonance, ROOM_LABELS } from '../room-resonance'
import { refreshStreakBadge } from '../../composables/useTrayBadge'
import { computeStudyStreak } from './index'
import type { Note } from '../../types'

/** 跨房间共鸣 + 托盘角标：宿主只注入笔记 ref 与 load 回调，生命周期原样登记 */
export function useStudyResonance(notes: Ref<Note[]>, onReady: () => void) {
  const { crossRoomFeed, emitRoomSignal } = useRoomResonance()
  const externalFeed = computed(() => crossRoomFeed.value.filter(s => s.room !== 'study'))

  function roomLabel(r: keyof typeof ROOM_LABELS): string {
    return ROOM_LABELS[r]
  }

  function studySignalLabel(): string {
    const n = notes.value.length
    if (n === 0) return '书架还空着'
    const latest = [...notes.value].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )[0]
    return `${n} 篇思绪在架上 · 最近《${latest.title || '未命名'}》`
  }

  function emitStudySignal() {
    emitRoomSignal({
      room: 'study',
      kind: 'note',
      label: studySignalLabel(),
      detail: '本地书房·思绪沉淀',
      ts: Date.now(),
    })
  }

  onMounted(() => {
    onReady()
    emitStudySignal()
    // R2: 进入思绪书房时刷新桌面角标（连续学习天数）
    void refreshStreakBadge(computeStudyStreak(notes.value))
  })
  // 笔记增减时刷新书房信号，让其他房间实时感知（守本地私有·不外发）
  watch(() => notes.value.length, emitStudySignal)
  // R2: 笔记增删改 → 实时刷新托盘角标
  watch(
    () => notes.value,
    (list) => { void refreshStreakBadge(computeStudyStreak(list)) },
    { deep: true },
  )

  return { externalFeed, roomLabel, emitStudySignal, studySignalLabel }
}
