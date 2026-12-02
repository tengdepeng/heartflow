// 阅读层导航与外观：上下篇、归架/移出、字号与主题常量。
import { computed, ref, type Ref } from 'vue'
import type { Article } from '../../../engine/library/types'

type TEmit = (e: any, ...args: any[]) => void

export interface IReaderNavDeps {
  article: () => Article
  collectionId: () => string | null | undefined
  siblings: () => Article[]
  emit: TEmit
  collections: Ref<Array<{ id: string; kind: string; title: string }>>
  api: typeof import('../../../engine/library/api')
}

export const READER_THEMES: Array<{ key: 'warm' | 'ink' | 'indigo' | 'night'; label: string }> = [
  { key: 'warm', label: '暖褐' },
  { key: 'ink', label: '墨绿' },
  { key: 'indigo', label: '靛蓝' },
  { key: 'night', label: '雪夜' },
]

/** 划线配色（与项目既有划线色一致：暖黄/暖橙/薄荷/天蓝/粉） */
export const READER_HL_COLORS: Array<{ key: string; label: string }> = [
  { key: 'mark', label: '暖黄' },
  { key: 'orange', label: '暖橙' },
  { key: 'mint', label: '薄荷' },
  { key: 'sky', label: '天蓝' },
  { key: 'rose', label: '粉' },
]

export function useArticleReaderNav(deps: IReaderNavDeps) {
  /** 可归架的目标文集（用户自建文集） */
  const targetCollections = computed(() =>
    deps.collections.value.filter((c) => c.kind === 'collection'),
  )

  const fontSize = ref(16)
  const theme = ref<'warm' | 'ink' | 'indigo' | 'night'>('warm')
  const copyTarget = ref('')

  const siblingIndex = computed(() =>
    deps.siblings().findIndex((s) => s.id === deps.article().id),
  )
  const prevArticle = computed(() => {
    const list = deps.siblings()
    const i = siblingIndex.value
    return i > 0 ? list[i - 1] : null
  })
  const nextArticle = computed(() => {
    const list = deps.siblings()
    const i = siblingIndex.value
    return i >= 0 && i < list.length - 1 ? list[i + 1] : null
  })

  async function copyTo(): Promise<void> {
    const target = copyTarget.value
    if (!target) return
    await deps.api.copyArticleTo(deps.article().id, target)
    copyTarget.value = ''
  }

  async function detachFromCurrent(): Promise<void> {
    const cid = deps.collectionId()
    if (!cid) return
    await deps.api.detachArticle(deps.article().id, cid)
    deps.emit('close')
  }

  async function markRead(): Promise<void> {
    await deps.api.updateArticle(deps.article().id, { readStatus: 'read', progress: 1 })
  }

  function bigger(): void {
    fontSize.value = Math.min(26, fontSize.value + 1)
  }
  function smaller(): void {
    fontSize.value = Math.max(14, fontSize.value - 1)
  }

  return {
    THEMES: READER_THEMES,
    HL_COLORS: READER_HL_COLORS,
    targetCollections,
    fontSize,
    theme,
    siblingIndex,
    prevArticle,
    nextArticle,
    copyTarget,
    copyTo,
    detachFromCurrent,
    markRead,
    bigger,
    smaller,
  }
}
