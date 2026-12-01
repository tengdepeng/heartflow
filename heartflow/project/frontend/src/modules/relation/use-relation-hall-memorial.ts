// ============================================================
// 羁绊之厅 · 留座 · 纪念座位（RelationHall.vue 逻辑簇）
// 自由文本关系 + passed/lost/far 原因，逐字迁自视图。
// ============================================================

import { reactive } from 'vue'
import type { Ref } from 'vue'
import type { MemorialSeat } from './memorial-seats'

export const MEMORIAL_REASONS: { value: MemorialSeat['reason']; label: string }[] = [
  { value: 'passed', label: '已故' },
  { value: 'lost', label: '失联' },
  { value: 'far', label: '远行' },
]

export interface MemorialDeps {
  seats: Ref<MemorialSeat[]>
  add: (seat: MemorialSeat) => void
}

export function useRelationHallMemorial(deps: MemorialDeps) {
  const memorialSeats = deps.seats

  const newMemorial = reactive<Omit<MemorialSeat, 'id' | 'createdAt'>>({
    name: '',
    relation: '',
    reason: 'passed',
    message: '',
  })

  function addMemorial() {
    if (!newMemorial.name.trim()) return
    const seat: MemorialSeat = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: newMemorial.name.trim(),
      relation: newMemorial.relation.trim(),
      reason: newMemorial.reason,
      message: newMemorial.message.trim(),
      createdAt: Date.now(),
    }
    deps.add(seat)
    newMemorial.name = ''
    newMemorial.relation = ''
    newMemorial.reason = 'passed'
    newMemorial.message = ''
  }

  return { MEMORIAL_REASONS, memorialSeats, newMemorial, addMemorial }
}
