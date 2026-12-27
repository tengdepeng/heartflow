import { computed, type Ref } from 'vue'
import { ROOM_LABELS, useRoomResonance } from '../room-resonance'
import { useReading, useReadingHall, useReadingInbox } from './index'

type TReading = ReturnType<typeof useReading>
type THall = ReturnType<typeof useReadingHall>
type TInbox = ReturnType<typeof useReadingInbox>

export interface TReadingSignalDeps {
  hall: THall
  inbox: TInbox
  reading: TReading
  readingText: Ref<string>
  activeTab: Ref<string>
  activeBookId: Ref<string>
  activeBookTitle: Ref<string>
  crossRoomFeed: ReturnType<typeof useRoomResonance>['crossRoomFeed']
  emitRoomSignal: ReturnType<typeof useRoomResonance>['emitRoomSignal']
}

/** 跨房间共鸣信号 + 待读箱打开 */
export function useReadingSignal(deps: TReadingSignalDeps) {
  const { hall, inbox, reading, readingText, activeTab, activeBookId, activeBookTitle, crossRoomFeed, emitRoomSignal } = deps

  const externalFeed = computed(() => crossRoomFeed.value.filter((s) => s.room !== 'reading'))

  function openInboxItem(id: string) {
    const item = inbox.inbox.value.find(i => i.id === id)
    const content = inbox.getInboxContent(id)
    if (!content) return
    activeTab.value = 'book'
    readingText.value = content
    reading.saveText()
    activeBookId.value = ''
    activeBookTitle.value = item?.title || '待读内容'
    // 非逐书正文接管当前阅读面：清掉上次书目指针，冷启动优先恢复这篇待读正文
    try { window.localStorage.removeItem('hf:reading:active-book') } catch { /* 忽略 */ }
    inbox.markInboxRead(id)
  }

  function roomLabel(r: keyof typeof ROOM_LABELS): string {
    return ROOM_LABELS[r]
  }

  function emitReadingSignal() {
    const stats = hall.getReadingStats()
    const readingNow = hall.getBooksByStatus('reading').length
    const label = stats.totalBooks === 0
      ? '书架还空着'
      : `藏书 ${stats.totalBooks} 本${readingNow > 0 ? ` · 在读 ${readingNow}` : ''}${stats.todayMinutes > 0 ? ` · 今日 ${stats.todayMinutes} 分` : ''}`
    emitRoomSignal({
      room: 'reading', kind: 'reading', label,
      detail: stats.finishedBooks > 0 ? `已读完 ${stats.finishedBooks} 本` : undefined,
      ts: Date.now(), strength: Math.min(1, hall.getGoalProgress().dailyProgress),
    })
  }

  return { externalFeed, openInboxItem, roomLabel, emitReadingSignal }
}
