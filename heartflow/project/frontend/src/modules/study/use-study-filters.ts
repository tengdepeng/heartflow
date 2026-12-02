import { computed, ref, watch, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import type { Note } from '../../types'
import {
  buildTagTree,
  tagHasChildren,
  tagInSubtree,
  visibleTagNodesOf,
} from './study-tag-tree'

/** 书房筛选：归档 / 标签（含嵌套树）/ G9 写作状态机，全部为本地 KV 持久化 */
export function useStudyFilters(notes: Ref<Note[]>) {
  const activeTag = ref('')
  const showArchived = ref(false)
  // G9 状态机筛选：当前选中的状态（'' = 全部）
  const activeStatus = ref<string>('')

  // G6 嵌套标签（默认关，本地持久化 hf:tag:nested）：
  // 标签支持 a/b/c 层级写法，存储保持字符串兼容（旧扁平标签 a 仍可用）。
  // 默认扁平兼容（不强制层级）；开关开启后标签筛选与标签云按层级展开/聚合。
  const NESTED_TAGS_KEY = 'hf:tag:nested'
  const nestedTags = ref<boolean>(storage.getKV(NESTED_TAGS_KEY, false))
  watch(nestedTags, v => storage.setKV(NESTED_TAGS_KEY, v))

  // G9 文稿库状态机（默认关，本地持久化 hf:note:status-machine）：
  // 给笔记一个独立的写作状态（草稿/写作中/修订/定稿），与归档概念解耦；
  // 状态存于单独的 KV 映射，不改动 Note 模型与 useNote().update() 签名。
  const STATUS_MACHINE_KEY = 'hf:note:status-machine'
  const STATUS_MAP_KEY = 'hf:note:status-map'
  type TNoteStatus = 'draft' | 'writing' | 'review' | 'final'
  const STATUS_ORDER: TNoteStatus[] = ['draft', 'writing', 'review', 'final']
  const STATUS_LABELS: Record<TNoteStatus, string> = {
    draft: '草稿',
    writing: '写作中',
    review: '修订',
    final: '定稿',
  }
  const statusMachine = ref<boolean>(storage.getKV(STATUS_MACHINE_KEY, false))
  watch(statusMachine, v => storage.setKV(STATUS_MACHINE_KEY, v))
  const statusMap = ref<Record<string, TNoteStatus>>(storage.getKV(STATUS_MAP_KEY, {}))
  watch(statusMap, v => storage.setKV(STATUS_MAP_KEY, v), { deep: true })

  /** 设置某笔记的写作状态（写回 statusMap，deep watch 自动持久化） */
  function onStatusChange(e: Event, note: Note): void {
    const val = (e.target as HTMLSelectElement).value as TNoteStatus
    statusMap.value = { ...statusMap.value, [note.id]: val }
  }

  // 标签树的数据源（受"已归档"开关影响，但不按标签过滤）
  const tagScopeNotes = computed(() =>
    notes.value.filter(n => !!n.archived === showArchived.value),
  )
  const tagTree = computed(() => buildTagTree(tagScopeNotes.value))

  // 折叠态仅会话内记忆（不持久化）；键为路径
  const tagExpanded = ref<Record<string, boolean>>({})
  function isTagExpanded(path: string): boolean { return !!tagExpanded.value[path] }
  function toggleTagExpanded(path: string): void {
    tagExpanded.value = { ...tagExpanded.value, [path]: !isTagExpanded(path) }
  }

  const visibleTagNodes = computed(() => visibleTagNodesOf(tagTree.value, isTagExpanded))

  /** 点 a 展开 a/b、a/c，同时按子树聚合筛选 */
  function selectTagNode(node: { path: string; children: unknown[] }): void {
    if (node.children.length) toggleTagExpanded(node.path)
    activeTag.value = activeTag.value === node.path ? '' : node.path
  }

  /** 供模板调用的绑定版（原宿主签名 tagHasChildren(path)） */
  function tagHasChildrenOf(path: string): boolean {
    return tagHasChildren(tagTree.value, path)
  }

  const filteredNotes = computed(() => {
    let base = notes.value.filter(n => !!n.archived === showArchived.value)
    // G9 状态机筛选（仅开启且选中具体状态时生效；'' = 全部）
    if (statusMachine.value && activeStatus.value) {
      base = base.filter(n => (statusMap.value[n.id] ?? 'draft') === activeStatus.value)
    }
    if (!activeTag.value) return base
    if (nestedTags.value) return base.filter(n => tagInSubtree(n, activeTag.value))
    return base.filter(n => n.tags.includes(activeTag.value))
  })
  const archivedCount = computed(() => notes.value.filter(n => n.archived && !n.deletedAt).length)

  return {
    activeTag, showArchived, activeStatus,
    STATUS_ORDER, STATUS_LABELS, statusMachine, statusMap, nestedTags,
    onStatusChange,
    tagTree, isTagExpanded, toggleTagExpanded, visibleTagNodes,
    selectTagNode, tagHasChildrenOf,
    filteredNotes, archivedCount,
  }
}
