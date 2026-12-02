import { ref } from 'vue'
import type { Collection } from '../../../engine/library/types'
import * as api from '../../../engine/library/api'

interface ICreateCollectionInput {
  title: string
  subtitle: string
  spineColor: string
}

interface IArticleShelfCollectionActionsCtx {
  createCollection: (input: ICreateCollectionInput) => Promise<unknown>
  refreshCollections: () => Promise<void>
  userCollections: () => Collection[]
  builtinCollections: () => Collection[]
}

export function useArticleShelfCollectionActions(ctx: IArticleShelfCollectionActionsCtx) {
  // ───────────────── 新建文集 ─────────────────
  const creating = ref(false)
  const draftTitle = ref('')
  const draftSubtitle = ref('')
  const draftColor = ref('')

  /** 备选书脊色（玻璃拟态下用低饱和金属色） */
  const SPINE_COLORS = ['#c49a5a', '#7a9bb5', '#a8798f', '#7fa07a', '#b58b6b', '#8b86c4'] as const

  function startCreate(): void {
    creating.value = true
    draftTitle.value = ''
    draftSubtitle.value = ''
    draftColor.value = SPINE_COLORS[0]
  }

  function cancelCreate(): void {
    creating.value = false
  }

  async function submitCreate(): Promise<void> {
    const title = draftTitle.value.trim()
    if (!title) return
    await ctx.createCollection({ title, subtitle: draftSubtitle.value.trim(), spineColor: draftColor.value })
    creating.value = false
  }

  // ───────────────── 删除文集（两步确认，明确「文章保留」） ─────────────────
  const confirmDeleteId = ref<string | null>(null)

  function askDelete(id: string): void {
    confirmDeleteId.value = id
  }

  function cancelDelete(): void {
    confirmDeleteId.value = null
  }

  async function doDelete(c: Collection): Promise<void> {
    confirmDeleteId.value = null
    await api.deleteCollection(c.id)
    await ctx.refreshCollections()
  }

  // ───────────────── 拖拽排序（自研 HTML5 drag，零第三方依赖） ─────────────────
  const dragIndex = ref<number | null>(null)
  const overIndex = ref<number | null>(null)

  function onDragStart(index: number, e: DragEvent): void {
    dragIndex.value = index
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      // Firefox 需要设置数据才会触发 drag
      e.dataTransfer.setData('text/plain', String(index))
    }
  }

  function onDragOver(index: number, e: DragEvent): void {
    e.preventDefault()
    overIndex.value = index
  }

  function onDragLeave(): void {
    overIndex.value = null
  }

  async function onDrop(index: number, e: DragEvent): Promise<void> {
    e.preventDefault()
    const from = dragIndex.value
    dragIndex.value = null
    overIndex.value = null
    if (from === null || from === index) return
    const next = ctx.userCollections().slice()
    const [moved] = next.splice(from, 1)
    if (!moved) return
    next.splice(index, 0, moved)
    // 内置容器固定在前，整体 id 顺序一次性提交
    const orderedIds = [...ctx.builtinCollections().map((c) => c.id), ...next.map((c) => c.id)]
    await api.reorderCollections(orderedIds)
    await ctx.refreshCollections()
  }

  return {
    creating,
    draftTitle,
    draftSubtitle,
    draftColor,
    SPINE_COLORS,
    startCreate,
    cancelCreate,
    submitCreate,
    confirmDeleteId,
    askDelete,
    cancelDelete,
    doDelete,
    dragIndex,
    overIndex,
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
  }
}
