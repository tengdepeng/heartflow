// ============================================================
// 逐日心锚 · 图片日记 · 跨房间桥（photo-diary-bridge.ts）
// ------------------------------------------------------------
// 目的：让其它房间（如计时器 TimerControls）能「完成并留影」——
//   **不在其它房间里重复造照片 UI**，只发一个本地「意图」，
//   由 PhotoDiaryPanel 监听并打开当天录入区（宪法第2条：接线优先，不重复造功能）。
//
// 本地私有（宪法第1条）：纯内存 intent，不落盘、不发网络、无跨设备。
// ============================================================

import { computed, ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import { usePhotoDiary } from './photo-diary'
import { buildDailyMoments, dailyRitualCue } from './photo-diary-analytics'
import type { IPhotoDailyMoment, IPhotoRitualCue } from './photo-diary-analytics'

/** 留影意图：目标日期 + 自增 nonce（同一天再次请求也能触发） */
export const photoCaptureIntent = ref<{ date: string; nonce: number } | null>(null)
let nonce = 0

/** 请求「完成并留影」：由其它房间调用（如计时完成按钮）。缺省日期 = 今天本地键 */
export function requestPhotoCapture(date?: string): void {
  nonce += 1
  photoCaptureIntent.value = { date: date || getLocalDateKey(), nonce }
}

/** 面板消费意图（取出即清空，避免重复响应同一次请求） */
export function consumePhotoCaptureIntent(): { date: string; nonce: number } | null {
  const cur = photoCaptureIntent.value
  photoCaptureIntent.value = null
  return cur
}

/** 当前是否有待消费的留影意图（面板 watch 用） */
export function hasPhotoCaptureIntent(): boolean {
  return photoCaptureIntent.value !== null
}

/**
 * 跨房间只读视图：供 Dock / 其它房间展示「今日照片」与仪式感提示。
 * 复用同一个单例 diary（模块级 ref），不新增数据副本。
 */
export function usePhotoDiaryBridge() {
  const diary = usePhotoDiary()
  const todayKey = computed<string>(() => getLocalDateKey())
  const todayCount = computed<number>(() => diary.getByDate(todayKey.value)?.images.length ?? 0)
  const cue = computed<IPhotoRitualCue>(() => dailyRitualCue(diary.entries.value, todayKey.value))
  const moments = computed<IPhotoDailyMoment[]>(() => buildDailyMoments(diary.entries.value, todayKey.value))
  return { diary, todayKey, todayCount, cue, moments }
}
