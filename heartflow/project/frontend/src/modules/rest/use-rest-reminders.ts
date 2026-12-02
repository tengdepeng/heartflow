// Rest.vue H12 定时桌面提醒 UI 簇：从视图抽出，功能守恒
import { ref } from 'vue'
import { useNotificationScheduler } from '../../composables/useNotificationScheduler'

export function useRestReminders() {
  const {
    reminders: hfReminders,
    add: _hfScheduleAdd,
    toggle: hfToggleReminder,
    remove: hfRemoveReminder,
  } = useNotificationScheduler()
  const hfNewTitle = ref('')
  const hfNewMinute = ref(0)

  function hfAddReminder() {
    if (!hfNewTitle.value.trim()) return
    _hfScheduleAdd({
      title: hfNewTitle.value.trim(),
      message: hfNewTitle.value.trim(),
      minute: Math.max(0, Math.min(59, hfNewMinute.value)),
      weekdays: [],
      enabled: true,
    })
    hfNewTitle.value = ''
    hfNewMinute.value = 0
  }

  return {
    hfReminders, hfNewTitle, hfNewMinute,
    hfAddReminder, hfToggleReminder, hfRemoveReminder,
  }
}
