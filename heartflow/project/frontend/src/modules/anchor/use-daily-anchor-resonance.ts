import { computed, watch } from 'vue'
import type { useAnchor } from './index'
import type { useRoomResonance, RoomKey, RoomSignal } from '../room-resonance'
import { aggregateClimate, ROOM_LABELS } from '../room-resonance'
import type { usePhotoDiary } from './photo-diary'
import { todayKey } from './photo-diary'

type TAnchorApi = ReturnType<typeof useAnchor>
type TResonanceApi = ReturnType<typeof useRoomResonance>
type TDiaryApi = ReturnType<typeof usePhotoDiary>

/**
 * 每日锚点页「跨房间共鸣」双向联动。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * 发射焦点信号（含照片日记），接收并过滤本房回声，仅呈现其他房间光痕。
 */
export function useDailyAnchorResonance(anchor: TAnchorApi, resonance: TResonanceApi, diary: TDiaryApi) {
  const { emitRoomSignal: emitAnchorResonance, crossRoomFeed, summarizeClimate, getSignals } = resonance
  diary.load()

  const externalFeed = computed<RoomSignal[]>(() => crossRoomFeed.value.filter((s) => s.room !== 'daily-anchor'))
  const externalClimate = computed(() => aggregateClimate(getSignals().filter((s) => s.room !== 'daily-anchor')))
  function roomLabel(r: RoomKey): string { return ROOM_LABELS[r] ?? r }

  const photoTotalCount = computed(() => diary.entries.value.reduce((s, e) => s + e.images.length, 0))
  const todayPhotoCount = computed(() => {
    const t = todayKey()
    return diary.entries.value.filter((e) => e.date === t).reduce((s, e) => s + e.images.length, 0)
  })

  function emitAnchorResonanceSignal() {
    const list = anchor.todayAnchors.value
    const pending = list.filter((a) => !a.done).length
    // 照片日记融入信号：今日有照片显今日张数，否则有历史则显总数（让其他房间感知照片活动）
    const photoPart = todayPhotoCount.value > 0
      ? ` · 今日 ${todayPhotoCount.value} 张照片`
      : photoTotalCount.value > 0
        ? ` · 共 ${photoTotalCount.value} 张照片`
        : ''
    emitAnchorResonance({
      room: 'daily-anchor',
      kind: 'focus',
      label: (pending > 0 ? `待完成 ${pending} 项心锚` : '今日心锚已清空') + photoPart,
      detail: list.length ? `今日共 ${list.length} 项` : (photoTotalCount.value ? `共 ${photoTotalCount.value} 张照片` : undefined),
      ts: Date.now(),
      strength: Math.min(1, pending / 5),
    })
  }
  // 心锚增减或照片增删均刷新本房共鸣信号（照片在子面板内改，模块级 entries 单例同步）
  watch([() => anchor.todayAnchors.value.length, photoTotalCount], emitAnchorResonanceSignal)

  return {
    emitAnchorResonanceSignal,
    externalFeed,
    externalClimate,
    roomLabel,
    summarizeClimate,
    photoTotalCount,
    todayPhotoCount,
  }
}
