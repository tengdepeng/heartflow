// ============================================================
// 羁绊之厅 · 重复联系人检测 / 合并（RelationHall.vue 逻辑簇）
// 同名 / 姓名相近 / 联系方式相同；须用户确认后才合并。
// ============================================================

import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import type { Person } from './types'
import { findDuplicates, suggestKeeper, mergePersons } from './relation-dedupe'
import type { DuplicateCandidate } from './relation-dedupe'

export interface DedupeDeps {
  reassignJournal: (fromId: string, toId: string) => void
  reassignAnniversaries: (fromId: string, toId: string) => void
  replace: (person: Person) => void
  remove: (id: string) => void
}

export function useRelationHallDedupe(persons: Ref<Person[]>, deps: DedupeDeps) {
  /** 可能的重复候选（按相似度降序） */
  const duplicateCandidates = computed<DuplicateCandidate[]>(() =>
    findDuplicates(persons.value),
  )

  /** 待确认合并的候选 */
  const mergeTarget = ref<DuplicateCandidate | null>(null)

  /** 合并计划：保留方 / 并入方（资料更丰富者保留） */
  const mergePlan = computed(() => {
    if (!mergeTarget.value) return null
    const a = persons.value.find((p) => p.id === mergeTarget.value!.aId)
    const b = persons.value.find((p) => p.id === mergeTarget.value!.bId)
    if (!a || !b) return null
    return suggestKeeper(a, b)
  })

  function confirmMerge(c: DuplicateCandidate) {
    mergeTarget.value = c
  }

  function doMerge() {
    const plan = mergePlan.value
    if (!plan) {
      mergeTarget.value = null
      return
    }
    const { keep, drop } = plan
    deps.reassignJournal(drop.id, keep.id)
    deps.reassignAnniversaries(drop.id, keep.id)
    deps.replace(mergePersons(keep, drop))
    deps.remove(drop.id)
    mergeTarget.value = null
  }

  return {
    duplicateCandidates,
    mergeTarget,
    mergePlan,
    confirmMerge,
    doMerge,
  }
}
