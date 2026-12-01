import { computed, type Ref } from 'vue'
import { SYMPTOM_SEVERITY_META } from './index'

export function useBgRecentLogs(logs: Ref<any[]>, searchQuery: Ref<string>, filterType: Ref<string>) {
  const recentLogs = computed(() =>
    logs.value
      .filter(l => {
        if (filterType.value && l.type !== filterType.value) return false
        if (searchQuery.value) {
          const q = searchQuery.value.toLowerCase()
          if (l.type === 'sleep' && !String(l.value.hours).includes(q)) return false
          if (l.type === 'exercise' && !(l.value.type || '').toLowerCase().includes(q) && !String(l.value.minutes).includes(q)) return false
          if (l.type === 'meal' && !(l.value.note || '').toLowerCase().includes(q)) return false
          if (l.type === 'symptom' && !(l.value.name || '').toLowerCase().includes(q)) return false
        }
        return true
      })
      .slice(0, 10).map(l => {
        const d = new Date(l.at)
        const time = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        if (l.type === 'sleep') return { id: l.id, icon: '😴', text: `睡眠 ${l.value.hours}h`, time }
        if (l.type === 'exercise') return { id: l.id, icon: '🏃', text: `${l.value.type || '运动'} ${l.value.minutes}分钟`, time }
        if (l.type === 'symptom') return { id: l.id, icon: '🩺', text: `症状 ${l.value.name} · ${SYMPTOM_SEVERITY_META[(l.value.severity ?? 0) as 0 | 1 | 2 | 3]?.label ?? ''}`, time }
        return { id: l.id, icon: '🍽', text: l.value.note, time }
      })
  )
  return { recentLogs }
}
