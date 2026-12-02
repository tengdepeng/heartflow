import { ref } from 'vue'
import type { EmotionRecord } from './types'
import {
  EMOTION_FLOWERS, EMOTION_OPTIONS, WEATHER_OPTIONS, INTENSITY_LEVELS, normalizeIntensity,
} from './index'

interface IExportDeps {
  getRecords: () => EmotionRecord[]
  remove: (id: string) => void
}

/** 情绪导出与删除：纯本地文本渲染，写操作仍走宿主注入的 remove。 */
export function useEmotionExport(deps: IExportDeps) {
  const { getRecords, remove } = deps

  const showExport = ref(false)
  const exportText = ref('')

  function toggleExport() {
    if (showExport.value) {
      showExport.value = false
      return
    }
    const records = getRecords()
    if (records.length === 0) {
      exportText.value = '暂无情绪记录。'
      showExport.value = true
      return
    }
    const lines = records.map(r => {
      const d = new Date(r.createdAt)
      const pad = (n: number) => n.toString().padStart(2, '0')
      const dateStr = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
      const typeLabel = EMOTION_FLOWERS[r.type]?.label || r.type
      const icon = EMOTION_OPTIONS.find(o => o.type === r.type)?.icon || ''
      const weatherPart = r.weather ? ` 天气：${WEATHER_OPTIONS.find(o => o.type === r.weather)?.label || ''}` : ''
      const intensityPart = r.intensity !== undefined
        ? ` 强度：${INTENSITY_LEVELS.find(l => l.value === normalizeIntensity(r.intensity))?.label || ''}`
        : ''
      const notePart = r.note ? ` 备注：${r.note}` : ''
      return `${icon} [${dateStr}] ${typeLabel}${intensityPart}${weatherPart}${notePart}`
    })
    exportText.value = `=== 情绪花房导出 ===\n总记录数：${records.length}\n\n${lines.join('\n')}`
    showExport.value = true
  }

  function deleteRecord(id: string) {
    remove(id)
  }

  return { showExport, exportText, toggleExport, deleteRecord }
}
