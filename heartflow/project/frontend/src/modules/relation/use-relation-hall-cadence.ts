// ============================================================
// 羁绊之厅 · 联系节奏与人物卡片视图模型（RelationHall.vue 逻辑簇）
// 节奏状态 + 档案摘要行 + 圈子 + 会话建议，逐字迁自视图。
// ============================================================

import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import type { Person } from './types'
import type { InteractionEntry, Anniversary } from './interaction-journal'
import type { CadenceStatus } from './relation-cadence'
import { computeCadenceStatus, buildCadenceBoard, summarizeCadence } from './relation-cadence'
import type { PromptLine } from './relation-prompts'
import { promptsFor } from './relation-prompts'
import type { ProfileLine } from './relation-profile'
import { profileLines } from './relation-profile'
import { normalizeCircles } from './relation-circles'

export interface PersonCardVM {
  person: Person
  cadence: CadenceStatus | null
  profile: ProfileLine[]
  circles: string[]
  openers: PromptLine[]
  topics: PromptLine[]
  followUp: PromptLine | null
}

export function useRelationHallCadence(
  persons: Ref<Person[]>,
  interactions: Ref<InteractionEntry[]>,
  anniversaries: Ref<Anniversary[]>,
  filteredPersons: ComputedRef<Person[]>,
) {
  /** 各人联系节奏状态（含未设节奏者，state='none'） */
  const cadenceByPerson = computed<Map<string, CadenceStatus>>(() => {
    const map = new Map<string, CadenceStatus>()
    for (const p of persons.value) {
      map.set(p.id, computeCadenceStatus(p, interactions.value))
    }
    return map
  })

  /** 节奏汇总：仅统计设了节奏的人 */
  const cadenceSummary = computed(() =>
    summarizeCadence(buildCadenceBoard(persons.value, interactions.value)),
  )

  const personCards = computed<PersonCardVM[]>(() =>
    filteredPersons.value.map((person) => {
      const status = cadenceByPerson.value.get(person.id)
      const prompts = promptsFor(person, {
        interactions: interactions.value,
        anniversaries: anniversaries.value,
      })
      return {
        person,
        cadence: status && status.state !== 'none' ? status : null,
        profile: profileLines(person.profile).slice(0, 3),
        circles: normalizeCircles(person.circles),
        openers: prompts.openers,
        topics: prompts.topics,
        followUp: prompts.followUp,
      }
    }),
  )

  /** 「聊点什么」展开的卡片 id（同一时刻只展开一张） */
  const promptOpenId = ref<string | null>(null)
  function togglePrompt(id: string) {
    promptOpenId.value = promptOpenId.value === id ? null : id
  }

  return {
    cadenceByPerson,
    cadenceSummary,
    personCards,
    promptOpenId,
    togglePrompt,
  }
}
