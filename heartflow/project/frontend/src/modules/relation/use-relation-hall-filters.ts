// ============================================================
// 羁绊之厅 · 搜索/关系/圈子/排序筛选（RelationHall.vue 逻辑簇）
// 从视图逐字迁出，状态与筛选顺序零变化。
// ============================================================

import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import type { Person } from './types'
import { UNCIRCLED_KEY, buildCircleBoard, filterByCircle } from './relation-circles'

export function useRelationHallFilters(persons: Ref<Person[]>) {
  const searchQuery = ref('')
  const activeRelationFilter = ref('all')
  /** 'all' = 全部；UNCIRCLED_KEY = 未归圈；其余为圈子名 */
  const activeCircleFilter = ref<string>('all')
  const sortOrder = ref('closeness-desc')

  const relationFilterOptions = [
    { value: 'all', label: '全部' },
    { value: 'family', label: '家人' },
    { value: 'lover', label: '伴侣' },
    { value: 'friend', label: '朋友' },
    { value: 'colleague', label: '同事' },
    { value: 'mentor', label: '导师' },
    { value: 'other', label: '其他' },
  ]

  const circleBoard = computed(() => buildCircleBoard(persons.value))

  /** 圈子筛选选项：全部 + 各圈子（含人数）+ 未归圈（有人时才出） */
  const circleFilterOptions = computed(() => {
    const opts: { value: string; label: string; count: number }[] = [
      { value: 'all', label: '全部', count: persons.value.length },
    ]
    for (const g of circleBoard.value.groups) {
      opts.push({ value: g.name, label: g.name, count: g.count })
    }
    if (circleBoard.value.uncircled > 0) {
      opts.push({ value: UNCIRCLED_KEY, label: '未归圈', count: circleBoard.value.uncircled })
    }
    return opts
  })

  const filteredPersons = computed(() => {
    let list = [...persons.value]
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q) ||
        (p.tags || []).some(t => t.toLowerCase().includes(q))
      )
    }
    if (activeRelationFilter.value !== 'all') {
      list = list.filter(p => p.relation === activeRelationFilter.value)
    }
    list = filterByCircle(list, activeCircleFilter.value)
    if (sortOrder.value === 'closeness-desc') {
      list.sort((a, b) => (b.closeness || 0) - (a.closeness || 0))
    } else if (sortOrder.value === 'closeness-asc') {
      list.sort((a, b) => (a.closeness || 0) - (b.closeness || 0))
    }
    return list
  })

  return {
    searchQuery,
    activeRelationFilter,
    activeCircleFilter,
    sortOrder,
    relationFilterOptions,
    circleBoard,
    circleFilterOptions,
    filteredPersons,
  }
}
