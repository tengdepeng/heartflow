// 业脉 · 搜索筛选 / 圈层派生 / 概览统计
import { computed, ref, type Ref } from 'vue'
import type { CareerContact as Contact, CareerProject } from './career'
import { TIER_DEFS, type TierDisplay } from './career-view-data'

export function useCareerFilters(contacts: Ref<Contact[]>, projects: Ref<CareerProject[]>) {
  const searchQuery = ref('')
  const activeTierFilter = ref<string | null>(null)

  const filteredTiers = computed<TierDisplay[]>(() => {
    let filtered = contacts.value
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      filtered = filtered.filter(c => c.name.toLowerCase().includes(q))
    }
    return TIER_DEFS
      .filter(def => activeTierFilter.value === null || activeTierFilter.value === def.id)
      .map(def => {
        const tierContacts = filtered.filter(c => c.tier === def.id)
        const avg = tierContacts.length > 0
          ? Math.round(tierContacts.reduce((s, c) => s + c.affinity, 0) / tierContacts.length * 10)
          : 0
        return {
          ...def,
          contacts: tierContacts.map(c => ({ ...c })),
          avgAffinity: avg,
          avgAffinityText: tierContacts.length > 0 ? (avg / 10).toFixed(1) : '--',
        }
      })
  })

  const overview = computed(() => {
    const totalContacts = contacts.value.length
    const activeProjects = projects.value.filter(p => p.status === 'active').length
    const networkScore = Math.min(100, totalContacts * 5 + activeProjects * 10)
    return { totalContacts, activeProjects, networkScore }
  })

  return { searchQuery, activeTierFilter, filteredTiers, overview }
}
