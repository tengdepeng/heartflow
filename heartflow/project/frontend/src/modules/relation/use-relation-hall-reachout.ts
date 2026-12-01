// ============================================================
// 羁绊之厅 · 今日触达（RelationHall.vue 逻辑簇）
// 只读清单：节奏逾期/到点 + 纪念日临近 + 长期疏远。
// ============================================================

import { computed } from 'vue'
import type { Ref } from 'vue'
import type { Person } from './types'
import type { InteractionEntry, Anniversary } from './interaction-journal'
import {
  REACHOUT_REASON_META,
  buildReachOutList,
  summarizeReachOut,
} from './relation-reachout'
import type { ReachOutBoard, ReachOutReason } from './relation-reachout'

export function useRelationHallReachOut(
  persons: Ref<Person[]>,
  interactions: Ref<InteractionEntry[]>,
  anniversaries: Ref<Anniversary[]>,
  onFocus: (person: Person) => void,
) {
  const reachOutBoard = computed<ReachOutBoard>(() =>
    summarizeReachOut(
      buildReachOutList(
        persons.value,
        interactions.value,
        anniversaries.value,
      ),
    ),
  )

  /** 各来源命中人数（仅显示命中的来源） */
  const reachOutChips = computed(() =>
    (Object.keys(REACHOUT_REASON_META) as ReachOutReason[])
      .filter((r) => reachOutBoard.value.byReason[r] > 0)
      .map((r) => ({
        reason: r,
        label: REACHOUT_REASON_META[r].label,
        color: REACHOUT_REASON_META[r].color,
        count: reachOutBoard.value.byReason[r],
      })),
  )

  /** 点击触达项 → 打开该人编辑弹窗 */
  function focusReachOut(personId: string) {
    const person = persons.value.find((p) => p.id === personId)
    if (person) onFocus(person)
  }

  return { reachOutBoard, reachOutChips, focusReachOut }
}
