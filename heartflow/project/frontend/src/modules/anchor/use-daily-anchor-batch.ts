import { ref, computed } from 'vue'
import type { useAnchor } from './index'
import type { useAnchorBatch } from './anchor-batch'
import type { BatchOperationType } from './anchor-batch'

type TAnchorApi = ReturnType<typeof useAnchor>
type TBatchApi = ReturnType<typeof useAnchorBatch>

interface IBatchResult {
  success: boolean
  successCount: number
  failureCount: number
  errors: string[]
}

/**
 * 每日锚点页「批量管理」交互状态机。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * anchor / anchorBatch 为模块级单例，由视图注入，避免重复创建与循环 import。
 */
export function useDailyAnchorBatch(anchor: TAnchorApi, anchorBatch: TBatchApi) {
  const batchMode = ref(false)
  const batchTagInput = ref('')
  const batchCategoryInput = ref('')
  const batchConfirmDelete = ref(false)
  const batchResult = ref<IBatchResult | null>(null)

  const selectedCount = computed(() => anchorBatch.getSelectionCount())

  function toggleBatchMode() {
    batchMode.value = !batchMode.value
    if (!batchMode.value) {
      anchorBatch.clearSelection()
      batchResult.value = null
      batchConfirmDelete.value = false
    }
  }

  function executeBatch(op: BatchOperationType) {
    batchResult.value = null
    batchConfirmDelete.value = false
    const ids = [...anchorBatch.selection.value.selectedIds]
    if (ids.length === 0) return

    const allAnchors = anchor.anchors ? anchor.anchors.value : []
    let result: ReturnType<TBatchApi['batchComplete']> | undefined

    switch (op) {
      case 'complete':
        result = anchorBatch.batchComplete(allAnchors, ids, (id) => { anchor.markDone(id); return true })
        break
      case 'postpone':
        result = anchorBatch.batchPostpone(allAnchors, ids, (id) => anchor.postponeToTomorrow(id))
        break
      case 'setPriority':
        result = anchorBatch.batchSetPriority(allAnchors, ids, 'must', (id, pri) => anchor.setPriority(id, pri))
        break
      case 'addTag':
        if (batchTagInput.value.trim()) {
          result = anchorBatch.batchAddTag(allAnchors, ids, batchTagInput.value.trim(), (id, tag) => anchor.addTag(id, tag))
          batchTagInput.value = ''
        }
        break
      case 'removeTag':
        if (batchTagInput.value.trim()) {
          result = anchorBatch.batchRemoveTag(allAnchors, ids, batchTagInput.value.trim(), (id, tag) => anchor.removeTag(id, tag))
          batchTagInput.value = ''
        }
        break
      case 'setCategory':
        if (batchCategoryInput.value.trim()) {
          result = anchorBatch.batchSetCategory(allAnchors, ids, batchCategoryInput.value.trim(), (id, updates) => anchor.update(id, updates))
          batchCategoryInput.value = ''
        }
        break
      case 'moveToPool':
        result = anchorBatch.batchMoveToPool(allAnchors, ids, (id) => anchor.returnToPool(id))
        break
      case 'placeFromPool':
        result = anchorBatch.batchPlaceFromPool(allAnchors, ids, 'can', (id, pri) => anchor.placeFromPool(id, pri))
        break
      case 'delete':
        if (!batchConfirmDelete.value) {
          batchConfirmDelete.value = true
          return
        }
        result = anchorBatch.batchDelete(allAnchors, ids, (id) => anchor.remove(id), 'confirmed')
        batchConfirmDelete.value = false
        break
      case 'duplicate':
        result = anchorBatch.batchDuplicate(allAnchors, ids, (text, pri, extra) => anchor.addRaw(text, pri, extra))
        break
    }

    if (result) {
      batchResult.value = {
        success: result.success,
        successCount: result.successCount,
        failureCount: result.failureCount,
        errors: result.errors,
      }
      anchorBatch.clearSelection()
    }
  }

  return {
    batchMode,
    batchTagInput,
    batchCategoryInput,
    batchConfirmDelete,
    batchResult,
    selectedCount,
    toggleBatchMode,
    executeBatch,
  }
}
