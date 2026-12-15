// 材质工坊 · 房间模板市场接入簇
// 负责：模板列表查询 / 筛选 / 预览 / 吸取（把 presetNotes 真正写入 notes storage）
import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import { notes, persistNotesState } from '../../engine/storage/notes-state'
import { syncLinksForNote } from '../study/note-links'
import { getLocalDateKey } from '../../utils/time'
import type { Note } from '../../types'
import {
  getAllRoomTemplates,
  getRoomTemplate,
  getTemplateSource,
  getTemplateStats,
  type RoomTemplate,
} from '../../engine/room-template'

// ES2020 兼容的全量替换（String.prototype.replaceAll 需 ES2021 lib）
function replaceAllLite(s: string, from: string, to: string): string {
  return s.split(from).join(to)
}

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
const TPL_TAG = '模板骨架'

interface AbsorbRecord {
  roomId: string
  templateId: string
  absorbedAt: number
}

/** 模板笔记的固定 id：tpl_{roomId}_{hash(title)}，保证同一模板多次吸取不会重复 */
function tplNoteId(roomId: string, title: string): string {
  // 简易 hash：取 title 的 32 位 charCode 叠加后转 base36
  let h = 0
  for (let i = 0; i < title.length; i++) {
    h = ((h << 5) - h + title.charCodeAt(i)) | 0
  }
  return `tpl_${roomId}_${Math.abs(h).toString(36)}`
}

/** 替换 skeleton 里的时间占位符 {date}/{week}/{year}/{quarter}/{season}
 *  注：{room} 已在 room-template 引擎层替换过，不再处理 */
function resolveSkeletonPlaceholders(skeleton: string): string {
  const now = new Date()
  const dateStr = getLocalDateKey(now) // YYYY-MM-DD（本地日历日）
  const year = String(now.getFullYear())
  const month = now.getMonth() + 1
  const quarter = `Q${Math.ceil(month / 3)}`
  const seasons = ['春', '夏', '秋', '冬']
  const season = seasons[Math.floor((month - 1) / 3)]

  // 计算周：ISO 周编号近似（足够模板用）
  const startOfYear = new Date(now.getFullYear(), 0, 1)
  const days = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000)
  const week = `${now.getFullYear()} W${String(Math.ceil((days + startOfYear.getDay() + 1) / 7)).padStart(2, '0')}`

  let result = skeleton
  result = replaceAllLite(result, '{date}', dateStr)
  result = replaceAllLite(result, '{year}', year)
  result = replaceAllLite(result, '{quarter}', quarter)
  result = replaceAllLite(result, '{week}', week)
  result = replaceAllLite(result, '{season}', season)
  result = replaceAllLite(result, '{future_date}', dateStr) // 时光胶囊用
  return result
}

/** 检查某个 roomId + presetNote.title 的模板笔记是否已存在 */
function tplNoteExists(roomId: string, title: string): boolean {
  const id = tplNoteId(roomId, title)
  // 先按固定 id 精确匹配（最快），再按 roomId + title 兜底（兼容历史无 id 的情况）
  if (notes.value.some((n) => n.id === id)) return true
  return notes.value.some(
    (n) => n.roomId === roomId && n.title.trim() === title.trim() && n.tags?.includes(TPL_TAG),
  )
}

/** 把模板的 presetNotes 真正写入 notes 存储（幂等） */
function applyPresetNotes(
  template: RoomTemplate,
): { created: number; skipped: number } {
  let created = 0
  let skipped = 0

  for (const preset of template.presetNotes) {
    if (tplNoteExists(template.roomId, preset.title)) {
      skipped++
      continue
    }

    const now = new Date().toISOString()
    const note: Note = {
      id: tplNoteId(template.roomId, preset.title),
      title: preset.title.trim(),
      content: resolveSkeletonPlaceholders(preset.skeleton),
      tags: [...preset.tags, TPL_TAG],
      createdAt: now,
      updatedAt: now,
      roomId: template.roomId,
    }
    notes.value.push(note)
    // 让双链图谱立即生效（模板骨架里常有 [[anchor]] / [[timeline]] 等占位符）
    syncLinksForNote(note.id, note.content, notes.value)
    created++
  }

  if (created > 0) {
    persistNotesState()
  }
  return { created, skipped }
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

  // ---- 吸取（把 presetNotes 真正写入 notes storage）----
  const absorbedList = ref<AbsorbRecord[]>(
    storage.getKV<AbsorbRecord[]>(ABSORBED_KEY, []) || [],
  )

  function isAbsorbed(roomId: string): boolean {
    return absorbedList.value.some((r) => r.roomId === roomId)
  }

  function absorbTemplate(roomId: string): { ok: boolean; message: string } {
    const tpl = getRoomTemplate(roomId)
    if (!tpl) return { ok: false, message: '模板不存在' }

    // 把 presetNotes 真正写入 notes（幂等：已存在的跳过）
    const { created, skipped } = applyPresetNotes(tpl)

    // 没创建任何笔记 → 说明全部已吸取过
    if (created === 0 && skipped === 0) {
      return { ok: false, message: '模板没有预设笔记' }
    }

    // 如果完全是重复操作，给友好提示
    if (created === 0 && skipped > 0) {
      return { ok: false, message: `「${tpl.displayName}」的笔记骨架已全部吸取过了（${skipped} 条）` }
    }

    // 记录吸取状态（只有在真的写入了新笔记时才标记）
    const record: AbsorbRecord = {
      roomId,
      templateId: roomId,
      absorbedAt: Date.now(),
    }
    if (!isAbsorbed(roomId)) {
      absorbedList.value.push(record)
      storage.setKV(ABSORBED_KEY, absorbedList.value)
    }

    const parts = [`已写入 ${created} 个预设笔记骨架`]
    if (skipped > 0) parts.push(`${skipped} 条已存在（跳过）`)
    return { ok: true, message: `${parts.join('，')}。「${tpl.displayName}」` }
  }

  function resetAbsorbed() {
    absorbedList.value = []
    storage.setKV(ABSORBED_KEY, [])
  }

  // ---- 一键吸取全部手写模板 ----
  function absorbAllHandwritten(): { ok: boolean; message: string } {
    const handwritten = allTemplates.filter(
      (t) => getTemplateSource(t.roomId) === 'handwritten',
    )
    if (!handwritten.length) {
      return { ok: false, message: '没有可吸取的手写模板' }
    }

    let totalCreated = 0
    let totalSkipped = 0
    const newlyAbsorbed: AbsorbRecord[] = []
    const now = Date.now()

    for (const t of handwritten) {
      const { created, skipped } = applyPresetNotes(t)
      totalCreated += created
      totalSkipped += skipped
      if (!isAbsorbed(t.roomId) && created > 0) {
        newlyAbsorbed.push({
          roomId: t.roomId,
          templateId: t.roomId,
          absorbedAt: now,
        })
      }
    }

    // 批量更新 KV 记录（仅在有新写入时）
    if (newlyAbsorbed.length > 0) {
      absorbedList.value = [...absorbedList.value, ...newlyAbsorbed]
      storage.setKV(ABSORBED_KEY, absorbedList.value)
    }

    if (totalCreated === 0) {
      return { ok: false, message: `全部 ${handwritten.length} 个手写模板的笔记骨架已吸取过（${totalSkipped} 条跳过）` }
    }

    const parts = [`已从 ${handwritten.length} 个手写模板中写入 ${totalCreated} 个预设笔记骨架`]
    if (totalSkipped > 0) parts.push(`${totalSkipped} 条已存在（跳过）`)
    return { ok: true, message: parts.join('，') }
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
