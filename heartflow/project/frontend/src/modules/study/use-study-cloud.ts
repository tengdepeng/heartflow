import { computed, ref, watch, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { tagFrequencies, pickRandom } from './index'
import { useNoteLinks } from './note-links'
import { useStudySerendipity } from './use-study-serendipity'
import { tagHasChildren } from './study-tag-tree'
import type { ITagNode, IVisibleTagNode } from './study-tag-tree'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import type { Note } from '../../types'

interface ICloudDeps {
  notes: Ref<Note[]>
  showArchived: Ref<boolean>
  tagTree: Ref<ITagNode[]>
  visibleTagNodes: Ref<IVisibleTagNode[]>
  activeTag: Ref<string>
  toggleTagExpanded: (path: string) => void
  /** 延迟求值：编辑器 composable 在本 composable 之后初始化 */
  getOpenEdit: () => (note: Note) => void
}

/** 标签云 + 随机回顾 + 每日偶遇：筛选态由宿主注入，不另建 store */
export function useStudyCloud(deps: ICloudDeps) {
  const { notes, showArchived, tagTree, activeTag, toggleTagExpanded, getOpenEdit } = deps

  // ---- 标签云数据源：当前书架可见笔记（受"已归档"开关影响，但不按标签过滤） ----
  const cloudNotes = computed(() =>
    notes.value.filter(n => !!n.archived === showArchived.value),
  )

  // ---- 标签云：词频 → 字号（min/max 钳制），按频率降序 ----
  const CLOUD_MIN_PX = 13
  const CLOUD_MAX_PX = 30
  const cloudItems = computed(() => {
    const freq = tagFrequencies(cloudNotes.value)
    const entries = Object.entries(freq)
    if (entries.length === 0) return []
    const counts = entries.map(e => e[1])
    const min = Math.min(...counts)
    const max = Math.max(...counts)
    return entries
      .map(([tag, count]) => {
        const ratio = max === min ? 0.6 : (count - min) / (max - min)
        const size = Math.round(CLOUD_MIN_PX + ratio * (CLOUD_MAX_PX - CLOUD_MIN_PX))
        return { tag, count, size }
      })
      .sort((a, b) => b.count - a.count)
  })

  // G6 嵌套标签云：复用 tagTree + 可见扁平化，按子树聚合计数 + 缩进
  const cloudNestedItems = computed(() => {
    const items = deps.visibleTagNodes.value
    if (items.length === 0) return []
    const counts = items.map(i => i.node.count)
    const min = Math.min(...counts)
    const max = Math.max(...counts)
    return items
      .map(({ node, depth }) => {
        const ratio = max === min ? 0.6 : (node.count - min) / (max - min)
        const size = Math.round(CLOUD_MIN_PX + ratio * (CLOUD_MAX_PX - CLOUD_MIN_PX))
        return { path: node.path, name: node.name, count: node.count, size, depth }
      })
      .sort((a, b) => b.count - a.count)
  })

  /** 标签云（嵌套态）点击：展开 + 子树聚合筛选 */
  function selectCloudNode(item: { path: string; name: string; count: number; depth: number }): void {
    if (tagHasChildren(tagTree.value, item.path)) toggleTagExpanded(item.path)
    activeTag.value = activeTag.value === item.path ? '' : item.path
  }

  // ---- 标签云可见性（storage key: hf:tagcloud_visible，默认 true） ----
  const TAG_CLOUD_KEY = 'hf:tagcloud_visible'
  const tagCloudVisible = ref<boolean>(storage.getKV(TAG_CLOUD_KEY, true))
  watch(tagCloudVisible, v => storage.setKV(TAG_CLOUD_KEY, v))

  function toggleCloudTag(tag: string) {
    activeTag.value = activeTag.value === tag ? '' : tag
  }

  // ---- 随机回顾（纯用户触发，绝不发推送） ----
  const recallNote = ref<Note | null>(null)

  function randomRecall() {
    recallNote.value = pickRandom(cloudNotes.value)
  }

  // Esc 关闭契约：随机回顾浮层（删除确认更晚渲染 ⇒ 处于栈顶，先关它）
  useEscapeDismiss(() => !!recallNote.value, () => { recallNote.value = null })

  // ---- 双向链接（INCR-229 薄委托化）：宿主从 note-links 引擎取数据，面板纯展示） ----
  const { getBacklinks, getOutgoingLinks } = useNoteLinks()
  const recallBacklinks = computed(() => recallNote.value ? getBacklinks(recallNote.value.id) : [])
  const recallOutgoing = computed(() => recallNote.value ? getOutgoingLinks(recallNote.value.id) : [])

  // ---- 每日随机回顾：flomo 式 3 条历史笔记偶遇（日期种子，每天同一组） ----
  const { dailySerendipity, refreshSerendipity } = useStudySerendipity(notes)

  function openRecallTarget() {
    if (recallNote.value) getOpenEdit()(recallNote.value)
  }

  return {
    cloudItems, cloudNestedItems, selectCloudNode,
    tagCloudVisible, toggleCloudTag,
    recallNote, randomRecall, recallBacklinks, recallOutgoing,
    dailySerendipity, refreshSerendipity, openRecallTarget,
  }
}
