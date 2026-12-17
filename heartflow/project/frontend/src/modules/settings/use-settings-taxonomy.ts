// ============================================================
// 设置页 · 分类体系与自定义分组拖拽（从 Settings.vue 抽出的内聚逻辑）
// 侧栏分类切换 + 自定义分组 CRUD 包装 + 上下拖动排序。
// taxonomy 依赖对象注入，逐字迁移零行为变化。
// ============================================================

import { ref } from 'vue'
import { askConfirm } from '../../composables/useConfirm'
import type { Ref } from 'vue'
import type { CustomGroup, NavTaxonomy } from '../room-taxonomy'

export interface ITaxonomyDeps {
  selectedTaxonomy: Ref<NavTaxonomy>
  customGroups: Ref<CustomGroup[]>
  TAXONOMY_ORDER: NavTaxonomy[]
  TAXONOMY_LABELS: Record<NavTaxonomy, string>
  setTaxonomy: (t: NavTaxonomy) => void
  renameCustomGroup: (id: string, name: string) => void
  createCustomGroup: (name?: string) => string
  deleteCustomGroup: (id: string) => void
  reorderCustomGroups: (from: number, to: number) => void
}

export function useSettingsTaxonomy(taxonomy: ITaxonomyDeps) {
  const {
    selectedTaxonomy,
    customGroups,
    TAXONOMY_ORDER,
    TAXONOMY_LABELS,
    setTaxonomy,
    renameCustomGroup,
    createCustomGroup,
    deleteCustomGroup,
    reorderCustomGroups,
  } = taxonomy

  // 删除自定义分组（仅解除归属，房间保留）
  async function deleteGroup(id: string) {
    if (await askConfirm('删除该分组？组内房间将回到「未分组」（不会删除房间）。', { danger: true })) {
      deleteCustomGroup(id)
    }
  }

  // 用户诉求：设置里的自定义分组之前只能改名/删/建，不能调顺序 → 加上下拖动排序。
  // customGroups 是 room-taxonomy 的模块级 ref 数组，splice 后 deep watch 自动持久化，
  // 侧栏自定义视图按此数组顺序渲染分组，故调序即同步侧栏分组先后。
  const groupDragFrom = ref(-1)
  const groupDragOver = ref(-1)
  function onGroupDragStart(i: number, e: DragEvent) {
    const t = e.target as HTMLElement | null
    // 从输入框/删除按钮起拖时取消（避免误拖文本、误触删除按钮）
    if (t && t.closest('input, button')) { e.preventDefault(); return }
    groupDragFrom.value = i
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      try { e.dataTransfer.setData('text/plain', String(i)) } catch { /* noop */ }
    }
    ;(e.currentTarget as HTMLElement).classList.add('is-dragging')
  }
  function onGroupDragOver(i: number, e: DragEvent) {
    if (groupDragFrom.value < 0) return
    e.preventDefault() // 允许 drop
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
    if (groupDragOver.value !== i) groupDragOver.value = i
  }
  function onGroupDragEnd(e: DragEvent) {
    ;(e.currentTarget as HTMLElement)?.classList?.remove('is-dragging')
    groupDragFrom.value = -1
    groupDragOver.value = -1
  }
  function onGroupDrop(i: number, e: DragEvent) {
    e.preventDefault()
    const from = groupDragFrom.value
    // 顺序调整交给 room-taxonomy.reorderCustomGroups（splice + deep watch 持久化），
    // 不在组件里裸改数组，便于单测断言且保证侧栏「自定义」视图同步顺序。
    if (from >= 0 && from !== i) reorderCustomGroups(from, i)
    ;(e.currentTarget as HTMLElement)?.classList?.remove('is-dragging')
    groupDragFrom.value = -1
    groupDragOver.value = -1
  }

  return {
    selectedTaxonomy,
    customGroups,
    TAXONOMY_ORDER,
    TAXONOMY_LABELS,
    setTaxonomy,
    renameCustomGroup,
    createCustomGroup,
    deleteGroup,
    groupDragFrom,
    groupDragOver,
    onGroupDragStart,
    onGroupDragOver,
    onGroupDragEnd,
    onGroupDrop,
  }
}
