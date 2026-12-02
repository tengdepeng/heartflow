import { computed, ref, type Ref } from 'vue'
import { getLocalDateKey, getLocalMonthKey } from '../../utils/time'
import type { WorkShift } from './index'

export type TShift = WorkShift

export interface TShiftOpsDeps {
  shifts: Ref<WorkShift[]>
  save: (list: WorkShift[]) => void
  saveHourlyRate: () => void
  hourlyRate: Ref<number>
}

/** 班次运营：时长计算 / 增删改 / 筛选 / 分页 / 统计概览 */
export function useShiftOperations(deps: TShiftOpsDeps) {
  const { shifts, save, saveHourlyRate, hourlyRate } = deps
  const todayStr = getLocalDateKey()
  const form = ref({ type: 'regular' as WorkShift['type'], date: todayStr, start: '09:00', end: '18:00', note: '' })
  const formError = ref('')
  const loadMoreCount = ref(15)

  function calcHours(start: string, end: string): number {
    const [sh, sm] = start.split(':').map(Number)
    const [eh, em] = end.split(':').map(Number)
    let h = eh - sh + (em - sm) / 60
    if (h <= 0) h += 24
    return Math.round(h * 10) / 10
  }
  const formValid = computed(() => {
    if (!form.value.date || !form.value.start || !form.value.end) return false
    const h = calcHours(form.value.start, form.value.end)
    return h > 0 && h <= 24
  })
  function addShift() {
    formError.value = ''
    const hours = calcHours(form.value.start, form.value.end)
    if (hours <= 0) { formError.value = '结束时间必须晚于开始时间'; return }
    if (hours > 24) { formError.value = '单次班次不能超过 24 小时'; return }
    shifts.value.unshift({
      id: `shift_${Date.now()}`, type: form.value.type, date: form.value.date,
      start: form.value.start, end: form.value.end, hours, note: form.value.note || undefined,
    })
    save(shifts.value)
    saveHourlyRate()
    form.value.note = ''
  }
  function removeShift(id: string) { shifts.value = shifts.value.filter(s => s.id !== id); save(shifts.value) }

  const filter = ref({ dateFrom: '', dateTo: '', type: 'all' as 'all' | WorkShift['type'] })
  const filterTypes: { value: 'all' | 'regular' | 'night' | 'overtime'; label: string }[] = [
    { value: 'all', label: '全部' }, { value: 'regular', label: '常规' },
    { value: 'night', label: '夜班' }, { value: 'overtime', label: '加班' },
  ]
  const hasActiveFilter = computed(() => filter.value.dateFrom !== '' || filter.value.dateTo !== '' || filter.value.type !== 'all')
  function clearFilter() { filter.value = { dateFrom: '', dateTo: '', type: 'all' } }
  const filteredShifts = computed(() => {
    let result = shifts.value
    if (filter.value.dateFrom) result = result.filter(s => s.date >= filter.value.dateFrom)
    if (filter.value.dateTo) result = result.filter(s => s.date <= filter.value.dateTo)
    if (filter.value.type !== 'all') result = result.filter(s => s.type === filter.value.type)
    return result
  })
  const paginatedShifts = computed(() => filteredShifts.value.slice(0, loadMoreCount.value))
  const hasMore = computed(() => filteredShifts.value.length > loadMoreCount.value)
  const estMonthly = computed(() => {
    const totalH = filteredShifts.value.slice(0, 30).reduce((s, shift) => {
      const rate = shift.type === 'overtime' ? 1.5 : shift.type === 'night' ? 1.3 : 1
      return s + shift.hours * rate * hourlyRate.value
    }, 0)
    return Math.round(totalH)
  })
  const statsOverview = computed(() => {
    const totalShifts = shifts.value.length
    const totalHours = Math.round(shifts.value.reduce((s, x) => s + x.hours, 0) * 10) / 10
    const curMonth = getLocalMonthKey(new Date())
    const monthShifts = shifts.value.filter(s => getLocalMonthKey(s.date) === curMonth)
    const monthHours = Math.round(monthShifts.reduce((s, x) => s + x.hours, 0) * 10) / 10
    const daysWithRecords = new Set(monthShifts.map(s => s.date)).size
    const avgDaily = daysWithRecords > 0 ? Math.round((monthHours / daysWithRecords) * 10) / 10 : 0
    return { totalShifts, totalHours, monthHours, avgDaily }
  })

  const editingId = ref<string | null>(null)
  const editForm = ref({ type: 'regular' as WorkShift['type'], date: '', start: '', end: '' })
  function startEdit(shift: WorkShift) {
    editingId.value = shift.id
    editForm.value = { type: shift.type, date: shift.date, start: shift.start, end: shift.end }
  }
  function saveEdit(id: string) {
    const idx = shifts.value.findIndex(s => s.id === id)
    if (idx === -1) return
    const hours = calcHours(editForm.value.start, editForm.value.end)
    shifts.value[idx] = { ...shifts.value[idx], type: editForm.value.type, date: editForm.value.date, start: editForm.value.start, end: editForm.value.end, hours }
    save(shifts.value)
    editingId.value = null
  }
  function cancelEdit() { editingId.value = null }
  function typeLabel(t: WorkShift['type']): string {
    return t === 'regular' ? '🔵 常规' : t === 'night' ? '🌙 夜班' : '🔴 加班'
  }

  return {
    form, formError, loadMoreCount, calcHours, formValid, addShift, removeShift,
    filter, filterTypes, hasActiveFilter, clearFilter, filteredShifts, paginatedShifts,
    hasMore, estMonthly, statsOverview, editingId, editForm, startEdit, saveEdit, cancelEdit, typeLabel,
  }
}
