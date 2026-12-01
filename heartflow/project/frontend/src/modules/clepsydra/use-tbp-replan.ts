// TimeBlockPanel: unfinished-block review with postpone / drop / back-to-pool actions.
import { computed, ref, type Ref } from 'vue'
import { collectUnfinishedBlocks, nextDateKey, replanSummary, type ReplanItem } from './replan'

export function useTbpReplan(tb: any, activeDate: Ref<string>) {
  const replanItems = computed<ReplanItem[]>(() => collectUnfinishedBlocks(tb.blocks.value, activeDate.value))
  const replanInfo = computed(() => replanSummary(tb.blocks.value, activeDate.value))
  const replanMsg = ref('')

  function flash(msg: string): void {
    replanMsg.value = msg
    setTimeout(() => (replanMsg.value = ''), 2200)
  }
  function replanTomorrow(item: ReplanItem): void {
    tb.setBlockPlacement(item.block.id, nextDateKey(activeDate.value), item.block.startMin)
    flash(`已顺延「${item.block.title}」到明日`)
  }
  function replanDrop(item: ReplanItem): void {
    tb.removeBlock(item.block.id)
    flash(`已删除「${item.block.title}」`)
  }
  function replanToPool(item: ReplanItem): void {
    const title = item.block.title
    if (item.hasTask && item.taskId) {
      tb.updateTask(item.taskId, { date: nextDateKey(activeDate.value) })
    }
    tb.removeBlock(item.block.id)
    flash(`「${title}」已移入待办池`)
  }

  return { replanItems, replanInfo, replanMsg, replanTomorrow, replanDrop, replanToPool }
}
