// SeasonalRituals.vue 仪式排序搜索 + 季节分布簇：从视图抽出，功能守恒
import { computed, ref, type Ref } from 'vue'
import { SEASON_META } from './index'

type SortField = 'name' | 'count' | 'lastCompleted'

/** 依赖注入：当前季节仪式列表 + 全量仪式列表（均为视图 srCtx 的 ref） */
export function useSrSortSearch(ctx: {
  currentSeasonRituals: Ref<any[]>
  rituals: Ref<any[]>
}) {
  const { currentSeasonRituals, rituals } = ctx
  const sortField = ref<SortField>('count')
  const sortOrder = ref<'asc' | 'desc'>('desc')
  const searchQuery = ref('')

  const sortOptions = [
    { field: 'name' as const, label: '名称' },
    { field: 'count' as const, label: '完成次数' },
    { field: 'lastCompleted' as const, label: '最近完成' },
  ]

  function setSort(field: SortField): void {
    if (sortField.value === field) {
      sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
    } else {
      sortField.value = field
      sortOrder.value = 'desc'
    }
  }

  /** 排序 & 过滤后的仪式列表 */
  const sortedRituals = computed(() => {
    let list = currentSeasonRituals.value
    // 搜索过滤
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase()
      list = list.filter(r =>
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q))
      )
    }
    // 排序
    const order = sortOrder.value === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      if (sortField.value === 'name') {
        return order * a.name.localeCompare(b.name)
      }
      if (sortField.value === 'count') {
        return order * (a.count - b.count)
      }
      // lastCompleted
      const aVal = a.lastCompletedAt ? new Date(a.lastCompletedAt).getTime() : 0
      const bVal = b.lastCompletedAt ? new Date(b.lastCompletedAt).getTime() : 0
      return order * (aVal - bVal)
    })
  })

  /** 季节分布统计 */
  const seasonDistribution = computed(() => {
    const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
    const total = rituals.value.length || 1
    return seasons.map(s => {
      const count = rituals.value.filter(r => r.season === s).length
      return {
        season: s,
        label: SEASON_META.find(m => m.key === s)?.label || s,
        icon: SEASON_META.find(m => m.key === s)?.icon || '',
        count,
        pct: Math.round((count / total) * 100),
      }
    })
  })

  return {
    sortField, sortOrder, searchQuery, sortOptions,
    setSort, sortedRituals, seasonDistribution,
  }
}
