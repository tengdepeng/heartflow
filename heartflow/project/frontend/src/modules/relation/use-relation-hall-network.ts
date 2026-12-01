// ============================================================
// 羁绊之厅 · 关系网径向布局 + 家脉树（RelationHall.vue 逻辑簇）
// 逐字迁自视图，坐标与成员横坐标算法零变化。
// ============================================================

import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import { RELATION_LABELS } from './types'
import type { Person } from './types'



export interface NetworkNode {
  id: string
  person: any
  x: number
  y: number
  name: string
  color: string
  closeness: number
  relLabel: string
}

export function useRelationHallNetwork(persons: Ref<Person[]>) {
  const hoveredPerson = ref<NetworkNode | null>(null)

  const networkLayout = computed<NetworkNode[]>(() => {
    const list = persons.value
    if (!list.length) return []
    const count = list.length
    const cx = 200
    const cy = 200
    const radius = 140
    return list.map((p, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2
      return {
        id: p.id,
        person: p,
        x: Number((cx + Math.cos(angle) * radius).toFixed(1)),
        y: Number((cy + Math.sin(angle) * radius).toFixed(1)),
        name: p.name,
        color: p.color || '#d4a574',
        closeness: p.closeness || 0.5,
        relLabel: RELATION_LABELS[p.relation] || '未知',
      }
    })
  })

  const familyMembers = computed(() => persons.value.filter(p => p.relation === 'family'))

  const svgWidth = 600

  function memberX(index: number): number {
    const count = familyMembers.value.length
    if (count === 0) return svgWidth / 2
    const spacing = Math.min(80, (svgWidth - 80) / Math.max(count - 1, 1))
    const totalWidth = (count - 1) * spacing
    const startX = (svgWidth - totalWidth) / 2
    return startX + index * spacing
  }

  return {
    hoveredPerson,
    networkLayout,
    familyMembers,
    svgWidth,
    memberX,
  }
}
