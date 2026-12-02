import { computed, ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import { showToast } from '../toast'
import { useRuleEffectPreview } from '../../composables/useConstitutionEffect'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import type { MutableRule } from '../../types'

type TStore = {
  mutableRules: MutableRule[]
  reorderRules: (ids: string[]) => void
  exportConstitution: () => string
  importConstitution: (data: unknown) => boolean
  updateRule: (id: string, updates: Partial<MutableRule>) => void
  initTracking: (id: string, target: number, period: 'daily' | 'weekly' | 'monthly') => void
  addRule: (rule: Omit<MutableRule, 'id' | 'order'>) => void
  removeRule: (id: string) => void
}

export interface TRuleOpsDeps {
  store: TStore
}

/** 规则运营：筛选 / 效果预览 / 拖拽排序 / 编辑表单 / 导入导出 / 删除 */
export function useRuleOperations(deps: TRuleOpsDeps) {
  const { store } = deps

  const sortedMutableRules = computed(() => store.mutableRules.slice().sort((a, b) => a.order - b.order))
  const searchQuery = ref('')
  const filterType = ref('all')
  const filteredRules = computed(() => {
    let list = sortedMutableRules.value
    if (filterType.value !== 'all') list = list.filter(r => r.type === filterType.value)
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase()
      list = list.filter(r => r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q))
    }
    return list
  })

  const expandedEffects = ref<Record<string, boolean>>({})
  function toggleEffectPreview(ruleId: string) {
    expandedEffects.value[ruleId] = !expandedEffects.value[ruleId]
  }
  const effectPreviewMap = computed(() => {
    const map: Record<string, { hasEffects: boolean; effectCount: number; effects: ReturnType<typeof useRuleEffectPreview>['effects']['value'] }> = {}
    for (const rule of sortedMutableRules.value) {
      const preview = useRuleEffectPreview(rule.id)
      map[rule.id] = { hasEffects: preview.hasEffects, effectCount: preview.effectCount, effects: preview.effects.value }
    }
    return map
  })

  let dragId: string | null = null
  function onDragStart(e: DragEvent, id: string) {
    dragId = id
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  }
  function onDragOver(_e: DragEvent, id: string) {
    if (!dragId || dragId === id) return
    const rules = sortedMutableRules.value
    const fromIdx = rules.findIndex(r => r.id === dragId)
    const toIdx = rules.findIndex(r => r.id === id)
    if (fromIdx === -1 || toIdx === -1) return
    const newOrder = rules.map(r => ({ id: r.id, order: r.order }))
    const [moved] = newOrder.splice(fromIdx, 1)
    newOrder.splice(toIdx, 0, moved)
    store.reorderRules(newOrder.map(r => r.id))
    dragId = id
  }
  function onDragEnd() { dragId = null }

  const importInputRef = ref<HTMLInputElement | null>(null)
  function handleExport() {
    const json = store.exportConstitution()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `constitution-${getLocalDateKey()}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('宪法已导出', 'success')
  }
  function triggerImport() { importInputRef.value?.click() }
  function handleImport(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string)
        if (store.importConstitution(data)) showToast('宪法已导入', 'success')
        else showToast('导入失败：格式不正确', 'error')
      } catch {
        showToast('导入失败：无法解析文件', 'error')
      }
    }
    reader.readAsText(file)
    input.value = ''
  }

  const showModal = ref(false)
  const isEditing = ref(false)
  const editingId = ref<string | null>(null)
  const form = ref({
    title: '', description: '', type: 'behavior' as MutableRule['type'],
    trackingTarget: 1, trackingPeriod: 'daily' as 'daily' | 'weekly' | 'monthly',
  })
  const canShowTracking = computed(() => form.value.type === 'behavior' || form.value.type === 'ritual')
  function resetForm(): void {
    form.value = { title: '', description: '', type: 'behavior', trackingTarget: 1, trackingPeriod: 'daily' }
    editingId.value = null
    isEditing.value = false
  }
  function openAddModal(): void { resetForm(); showModal.value = true }
  function openEditModal(rule: MutableRule): void {
    isEditing.value = true
    editingId.value = rule.id
    form.value = {
      title: rule.title, description: rule.description, type: rule.type,
      trackingTarget: rule.tracking?.target ?? 1, trackingPeriod: rule.tracking?.period ?? 'daily',
    }
    showModal.value = true
  }
  function closeModal(): void { showModal.value = false; resetForm() }
  useEscapeDismiss(() => showModal.value, closeModal)

  function saveRule(): void {
    if (!form.value.title.trim()) return
    if (isEditing.value && editingId.value) {
      store.updateRule(editingId.value, {
        title: form.value.title.trim(), description: form.value.description.trim(), type: form.value.type,
      })
      if (canShowTracking.value) store.initTracking(editingId.value, form.value.trackingTarget, form.value.trackingPeriod)
    } else {
      store.addRule({
        title: form.value.title.trim(), description: form.value.description.trim(),
        type: form.value.type, enabled: true,
        tracking: canShowTracking.value
          ? { count: 0, target: form.value.trackingTarget, period: form.value.trackingPeriod, lastReset: null }
          : undefined,
      })
    }
    closeModal()
  }

  const showDeleteConfirm = ref(false)
  const deletingRule = ref<MutableRule | null>(null)
  useEscapeDismiss(() => showDeleteConfirm.value, () => { showDeleteConfirm.value = false })
  function confirmDelete(rule: MutableRule): void { deletingRule.value = rule; showDeleteConfirm.value = true }
  function doDelete(): void {
    if (deletingRule.value) store.removeRule(deletingRule.value.id)
    showDeleteConfirm.value = false
    deletingRule.value = null
  }
  function formatDate(iso: string): string {
    if (!iso) return '—'
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  return {
    sortedMutableRules, searchQuery, filterType, filteredRules,
    expandedEffects, toggleEffectPreview, effectPreviewMap,
    onDragStart, onDragOver, onDragEnd,
    importInputRef, handleExport, triggerImport, handleImport,
    showModal, isEditing, editingId, form, canShowTracking, resetForm,
    openAddModal, openEditModal, closeModal, saveRule,
    showDeleteConfirm, deletingRule, confirmDelete, doDelete, formatDate,
  }
}
