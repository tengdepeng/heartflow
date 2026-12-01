// ============================================================
// 羁绊之厅 · 低摩擦互动速记（RelationHall.vue 逻辑簇）
// 「选人 + 类型 + 一句话」三步；本地记录，不联网、不预设情绪。
// ============================================================

import { computed, reactive, ref } from 'vue'
import type { Ref } from 'vue'
import type { Person } from './types'
import type { InteractionEntry, InteractionKind } from './interaction-journal'
import {
  QUICK_LOG_KINDS,
  emptyQuickLogDraft,
  normalizeQuickLogDraft,
  quickLogValid,
  recentLogPersons,
  recentLogEntries,
} from './relation-quick-log'

export interface QuickLogDeps {
  /** 落一条本地互动（mood 固定 neutral，不预设情绪） */
  record: (personId: string, kind: InteractionKind, mood: 'neutral', summary: string) => void
  /** 同步 lastContact，保持概览「最近联系」与节奏/触达口径一致 */
  syncLastContact: (personId: string) => void
}

export function useRelationHallQuickLog(
  persons: Ref<Person[]>,
  interactions: Ref<InteractionEntry[]>,
  deps: QuickLogDeps,
) {
  const showQuickLog = ref(false)
  const quickDraft = reactive(emptyQuickLogDraft())
  const quickShowAll = ref(false)
  /** 刚保存成功的提示（再次操作即清除） */
  const quickSaved = ref(false)

  /** 速记候选：最近互动过的在前，其余按亲密度；默认 8 个，可展开全部 */
  const quickCandidates = computed(() =>
    recentLogPersons(persons.value, interactions.value, quickShowAll.value ? persons.value.length : 8),
  )

  /** 候选是否被截断（用于「展开全部」按钮） */
  const quickHasMore = computed(() => persons.value.length > 8 && !quickShowAll.value)

  /** 最近记录回显（最多 5 条，带人物名与相对日） */
  const quickRecent = computed(() =>
    recentLogEntries(interactions.value, persons.value, new Date(), 5),
  )

  const quickCanSave = computed(() => quickLogValid(quickDraft))

  function openQuickLog() {
    Object.assign(quickDraft, emptyQuickLogDraft())
    quickShowAll.value = false
    quickSaved.value = false
    showQuickLog.value = true
  }

  function closeQuickLog() {
    showQuickLog.value = false
  }

  function pickQuickPerson(id: string) {
    quickDraft.personId = quickDraft.personId === id ? null : id
    quickSaved.value = false
  }

  function pickQuickKind(kind: (typeof QUICK_LOG_KINDS)[number]) {
    quickDraft.kind = kind
    quickSaved.value = false
  }

  function saveQuickLog() {
    const norm = normalizeQuickLogDraft(quickDraft)
    if (!norm) return
    deps.record(norm.personId, norm.kind, 'neutral', norm.summary)
    deps.syncLastContact(norm.personId)
    Object.assign(quickDraft, emptyQuickLogDraft())
    quickShowAll.value = false
    quickSaved.value = true
  }

  return {
    showQuickLog,
    quickDraft,
    quickShowAll,
    quickSaved,
    quickCandidates,
    quickHasMore,
    quickRecent,
    quickCanSave,
    openQuickLog,
    closeQuickLog,
    pickQuickPerson,
    pickQuickKind,
    saveQuickLog,
  }
}
