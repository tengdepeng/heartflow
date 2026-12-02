// 材质工坊 · 房间模板市场接入簇
// 负责：模板列表查询 / 筛选 / 预览 / 吸取（复制骨架到本地 storage）
import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  getAllRoomTemplates,
  getRoomTemplate,
  getTemplatesByFlavor,
  getTemplatesByDomain,
  getTemplateSource,
  getTemplateStats,
  type RoomTemplate,
} from '../../engine/room-template'

export type FlavorFilter = 'all' | RoomTemplate['flavor']
export type DomainFilter = 'all' | RoomTemplate['domain']
export type SourceFilter = 'all' | 'handwritten' | 'skeleton'

export const FLAVOR_LABELS: Record<FlavorFilter, string> = {
  all: '全部风味',
  reflection: '反思·向内',
  planning: '规划·向外',
  tracking: '追踪·数据',
  knowledge: '知识·学习',
  system: '系统·机制',
  ritual: '仪式·日常',
  creative: '创造·表达',
}

export const DOMAIN_LABELS: Record<DomainFilter, string> = {
  all: '全部领域',
  inward: '向内·自我',
  outward: '向外·关系',
  body: '身体·践行',
  knowledge: '知识·创造',
  work: '工作·收入',
  time: '时间·记忆',
  system: '系统·安全',
}

const ABSORBED_KEY = 'hf:room_template_absorbed'

interface AbsorbRecord {
  roomId: string
  templateId: string
  absorbedAt: number
}

export function useMwRoomTemplates() {
  // ---- 基础数据 ----
  const allTemplates = getAllRoomTemplates()
  const stats = getTemplateStats()

  // ---- 筛选状态 ----
  const flavorFilter = ref<FlavorFilter>('all')
  const domainFilter = ref<DomainFilter>('all')
  const sourceFilter = ref<SourceFilter>('all')
  const searchQuery = ref('')

  const filteredTemplates = computed<RoomTemplate[]>(() => {
    let list = allTemplates

    if (flavorFilter.value !== 'all') {
      list = list.filter((t) => t.flavor === flavorFilter.value)
    }
    if (domainFilter.value !== 'all') {
      list = list.filter((t) => t.domain === domainFilter.value)
    }
    if (sourceFilter.value !== 'all') {
      list = list.filter((t) => getTemplateSource(t.roomId) === sourceFilter.value)
    }
    const q = searchQuery.value.trim().toLowerCase()
    if (q) {
      list = list.filter((t) => {
        if (t.displayName.toLowerCase().includes(q)) return true
        if (t.tagline.toLowerCase().includes(q)) return true
        if (t.moodKeywords.some((k) => k.toLowerCase().includes(q))) return true
        if (t.presetNotes.some((n) => n.title.toLowerCase().includes(q))) return true
        return false
      })
    }
    return list
  })

  // ---- 选中 & 展开 ----
  const selectedRoomId = ref<string | null>(null)
  const expandedNoteIdx = ref<Record<string, boolean>>({})

  const selectedTemplate = computed<RoomTemplate | null>(() => {
    if (!selectedRoomId.value) return null
    return getRoomTemplate(selectedRoomId.value)
  })

  function selectRoom(roomId: string | null) {
    selectedRoomId.value = roomId
  }

  function toggleNoteExpand(noteKey: string) {
    expandedNoteIdx.value[noteKey] = !expandedNoteIdx.value[noteKey]
  }

  function isNoteExpanded(noteKey: string) {
    return !!expandedNoteIdx.value[noteKey]
  }

  // ---- 吸取（复制骨架到本地 storage）----
  const absorbedList = ref<AbsorbRecord[]>(
    storage.getKV<AbsorbRecord[]>(ABSORBED_KEY, []) || [],
  )

  function isAbsorbed(roomId: string): boolean {
    return absorbedList.value.some((r) => r.roomId === roomId)
  }

  function absorbTemplate(roomId: string): { ok: boolean; message: string } {
    const tpl = getRoomTemplate(roomId)
    if (!tpl) return { ok: false, message: '模板不存在' }
    if (isAbsorbed(roomId)) return { ok: false, message: '已吸取过了' }

    const record: AbsorbRecord = {
      roomId,
      templateId: roomId,
      absorbedAt: Date.now(),
    }
    absorbedList.value.push(record)
    storage.setKV(ABSORBED_KEY, absorbedList.value)

    return { ok: true, message: `已吸取「${tpl.displayName}」模板骨架（${tpl.presetNotes.length} 个预设笔记 · ${tpl.checkinQuestions.length} 个签到问题）` }
  }

  function resetAbsorbed() {
    absorbedList.value = []
    storage.setKV(ABSORBED_KEY, [])
  }

  // ---- 一键吸取全部手写模板 ----
  function absorbAllHandwritten(): { ok: boolean; message: string } {
    const handwritten = allTemplates.filter(
      (t) => getTemplateSource(t.roomId) === 'handwritten' && !isAbsorbed(t.roomId),
    )
    if (!handwritten.length) {
      return { ok: false, message: '没有可吸取的手写模板（都已吸取或无手写模板）' }
    }
    const now = Date.now()
    const newRecords = handwritten.map((t) => ({
      roomId: t.roomId,
      templateId: t.roomId,
      absorbedAt: now,
    }))
    absorbedList.value = [...absorbedList.value, ...newRecords]
    storage.setKV(ABSORBED_KEY, absorbedList.value)
    return { ok: true, message: `已一键吸取 ${handwritten.length} 个手写模板骨架` }
  }

  // ---- 模板按 flavor 分组（用于"模板概览"） ----
  const templatesByFlavor = computed(() => {
    const groups: Record<string, RoomTemplate[]> = {}
    for (const t of allTemplates) {
      if (!groups[t.flavor]) groups[t.flavor] = []
      groups[t.flavor].push(t)
    }
    return groups
  })

  return {
    // 基础
    stats,
    allTemplates,
    // 筛选
    flavorFilter,
    domainFilter,
    sourceFilter,
    searchQuery,
    filteredTemplates,
    FLAVOR_LABELS,
    DOMAIN_LABELS,
    // 选中/展开
    selectedRoomId,
    selectedTemplate,
    expandedNoteIdx,
    selectRoom,
    toggleNoteExpand,
    isNoteExpanded,
    // 吸取
    absorbedList,
    isAbsorbed,
    absorbTemplate,
    absorbAllHandwritten,
    resetAbsorbed,
    // 概览
    templatesByFlavor,
  }
}
