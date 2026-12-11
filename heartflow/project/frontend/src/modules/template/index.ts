// ============================================================
// 模板系统 · Pinia Store
// 管理模板 CRUD、搜索、应用、导出/导入
// ============================================================

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { RoomTemplate } from './types'
export type { RoomTemplate }
import { exportTemplate as toShareFormat, downloadTemplate } from './types'
import { getKV, setKV } from '../../engine/storage/kv'
import { searchMarket, type MarketSearchField } from '../../utils/market-search'

/** 模板搜索字段权重（名称 > 标签 > 作者 > 描述） */
const TEMPLATE_SEARCH_FIELDS: MarketSearchField<RoomTemplate>[] = [
  { weight: 10, get: t => t.name },
  { weight: 6, get: t => t.tags },
  { weight: 4, get: t => t.author },
  { weight: 2, get: t => t.description },
]

const TEMPLATE_STORAGE_KEY = 'hf:templates'
const APPLIED_ROOM_KEY = 'hf:applied_room_template'
const APPLIED_ADVISOR_KEY = 'hf:applied_advisor_template'
// 弹性条款（默认关）：允许用户编辑内置模板。覆盖层与出厂常量物理隔离，
// 关闭开关 = 零行为变化；改动写入独立键，恢复默认即删除覆盖项。
const BUILTIN_EDIT_KEY = 'hf:template:builtin-edit'
const OVERRIDES_KEY = 'hf:templates:overrides'

// ---- 内置模板 ----

const BUILTIN_ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'room-minimal-study',
    name: '极简书房',
    description: '干净、安静的专注空间，适合深度阅读与写作。',
    author: '心流工坊',
    version: '1.2.0',
    type: 'room',
    data: {
      layout: 'single-center',
      background: 'warm-wood',
      presetScene: 'mountain-cloud',
      widgets: ['timer', 'notes', 'goals'],
      style: {
        mode: 'dark',
        colors: {
          accent: '#a8967a',
          bgPrimary: '#0e0d0b',
          bgSecondary: '#17150f',
          textPrimary: '#e8e2d6',
          textSecondary: '#9a9284',
          border: 'rgba(255,255,255,0.06)',
        },
      },
    },
    createdAt: '2025-01-15T00:00:00.000Z',
    tags: ['专注', '阅读', '写作'],
  },
  {
    id: 'room-meditation-garden',
    name: '冥想庭院',
    description: '静谧的禅意空间，适合冥想、呼吸与情绪整理。',
    author: '心流工坊',
    version: '1.1.0',
    type: 'room',
    data: {
      layout: 'single-center',
      background: 'zen-garden',
      presetScene: 'forest-dawn',
      widgets: ['emotion', 'breathing', 'journal'],
      soundscape: 'forest-ambient',
      style: {
        mode: 'dark',
        colors: {
          accent: '#7fae8a',
          bgPrimary: '#080f0b',
          bgSecondary: '#0f1812',
          textPrimary: '#dceee0',
          textSecondary: '#8fa896',
          border: 'rgba(255,255,255,0.06)',
        },
      },
    },
    createdAt: '2025-02-20T00:00:00.000Z',
    tags: ['冥想', '放松', '自然'],
  },
  {
    id: 'room-dashboard',
    name: '效率看板',
    description: '一目了然的专注统计与任务看板，适合日回顾与规划。',
    author: '心流工坊',
    version: '1.1.0',
    type: 'room',
    data: {
      layout: 'grid',
      background: 'dark-professional',
      presetScene: 'none',
      widgets: ['stats', 'goals', 'timeline', 'calendar'],
      style: {
        mode: 'dark',
        colors: {
          accent: '#5b9bd5',
          bgPrimary: '#070b12',
          bgSecondary: '#0e1726',
          textPrimary: '#dce6f2',
          textSecondary: '#7f93ac',
          border: 'rgba(91,155,213,0.10)',
        },
      },
    },
    createdAt: '2025-03-10T00:00:00.000Z',
    tags: ['效率', '统计', '规划'],
  },
  {
    id: 'room-night-sanctuary',
    name: '深夜安全岛',
    description: '低刺激、暗色调的庇护空间，适合夜间情绪整理。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'room',
    data: {
      layout: 'single-center',
      background: 'deep-night',
      presetScene: 'snowy-night',
      widgets: ['emotion', 'journal'],
      dimming: 0.3,
      style: {
        mode: 'dark',
        colors: {
          accent: '#8a7fb0',
          bgPrimary: '#0a0812',
          bgSecondary: '#140f20',
          textPrimary: '#e2dcf0',
          textSecondary: '#9488ac',
          border: 'rgba(255,255,255,0.06)',
        },
      },
    },
    createdAt: '2025-04-05T00:00:00.000Z',
    tags: ['夜间', '情绪', '庇护'],
  },
  {
    id: 'room-body-temple',
    name: '身体温室',
    description: '融合运动记录与身体觉察的空间，适合晨间唤醒与晚间放松。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'room',
    data: {
      layout: 'split',
      background: 'warm-sunset',
      presetScene: 'autumn-courtyard',
      widgets: ['movement', 'breathing', 'body-stats'],
      style: {
        mode: 'dark',
        colors: {
          accent: '#d4a574',
          bgPrimary: '#0e0a06',
          bgSecondary: '#1a120a',
          textPrimary: '#f0e2d0',
          textSecondary: '#a8917a',
          border: 'rgba(255,255,255,0.06)',
        },
      },
    },
    createdAt: '2025-05-01T00:00:00.000Z',
    tags: ['运动', '身体', '觉察'],
  },
  {
    id: 'room-focus-peak',
    name: '专注峰顶',
    description: '高度专注的极简空间，排除一切干扰，适合高强度工作。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'room',
    data: {
      layout: 'fullscreen',
      background: 'sheer-white',
      presetScene: 'none',
      widgets: ['timer', 'progress'],
      dimming: 0.1,
      style: {
        mode: 'dark',
        colors: {
          accent: '#c9c9d4',
          bgPrimary: '#16161c',
          bgSecondary: '#22222a',
          textPrimary: '#f5f5f7',
          textSecondary: '#9a9aa6',
          border: 'rgba(255,255,255,0.08)',
        },
      },
    },
    createdAt: '2025-05-15T00:00:00.000Z',
    tags: ['专注', '极简', '高强度'],
  },
]

const BUILTIN_ADVISOR_TEMPLATES: RoomTemplate[] = [
  {
    id: 'advisor-wise-elder',
    name: '睿智长者',
    description: '沉稳、温和的引导型幕僚，适合需要鼓励与大局观的时刻。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'advisor',
    data: {
      persona: 'wise-elder',
      tone: 'gentle',
      traits: ['patience', 'wisdom', 'encouraging'],
      greeting: '孩子，今天的路，你走得很好。',
    },
    createdAt: '2025-01-20T00:00:00.000Z',
    tags: ['温和', '引导', '鼓励'],
  },
  {
    id: 'advisor-accountability-partner',
    name: '问责伙伴',
    description: '直接、干脆的督促型幕僚，帮你守住承诺、推进计划。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'advisor',
    data: {
      persona: 'accountability-partner',
      tone: 'direct',
      traits: ['firm', 'honest', 'motivating'],
      greeting: '你上周说这周要完成的事，开始了吗？',
    },
    createdAt: '2025-02-10T00:00:00.000Z',
    tags: ['督促', '直接', '效率'],
  },
  {
    id: 'advisor-creative-spark',
    name: '灵感火花',
    description: '天马行空、充满想象力的幕僚，适合创意产出与头脑风暴。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'advisor',
    data: {
      persona: 'creative-spark',
      tone: 'playful',
      traits: ['imaginative', 'curious', 'unconventional'],
      greeting: '嘿，如果今天没什么规则，你最想做什么？',
    },
    createdAt: '2025-03-01T00:00:00.000Z',
    tags: ['创意', '想象', '轻松'],
  },
  {
    id: 'advisor-mindful-observer',
    name: '静观者',
    description: '安静、内省的幕僚，帮助你觉察当下、梳理内心。',
    author: '心流工坊',
    version: '1.0.0',
    type: 'advisor',
    data: {
      persona: 'mindful-observer',
      tone: 'calm',
      traits: ['introspective', 'patient', 'observant'],
      greeting: '此刻，你感受到什么？',
    },
    createdAt: '2025-03-25T00:00:00.000Z',
    tags: ['内省', '静观', '情绪'],
  },
]

function isBuiltin(id: string): boolean {
  return BUILTIN_ROOM_TEMPLATES.some(t => t.id === id) || BUILTIN_ADVISOR_TEMPLATES.some(t => t.id === id)
}

/** 出厂模板快照（只读，恢复默认的数据源） */
function builtinById(id: string): RoomTemplate | undefined {
  return [...BUILTIN_ROOM_TEMPLATES, ...BUILTIN_ADVISOR_TEMPLATES].find(t => t.id === id)
}

/** 把覆盖项应用到内置模板：浅层白名单字段 + data 浅合并（仅已知键，杜绝结构漂移） */
function applyOverride(base: RoomTemplate, ov: Partial<RoomTemplate> | undefined): RoomTemplate {
  if (!ov || typeof ov !== 'object') return base
  const next: RoomTemplate = { ...base }
  if (typeof ov.name === 'string') next.name = ov.name
  if (typeof ov.description === 'string') next.description = ov.description
  if (Array.isArray(ov.tags)) next.tags = ov.tags
  if (ov.data && typeof ov.data === 'object') next.data = { ...base.data, ...ov.data }
  return next
}

export const useTemplateStore = defineStore('template', () => {
  // ---- 状态 ----
  const templates = ref<RoomTemplate[]>([...BUILTIN_ROOM_TEMPLATES, ...BUILTIN_ADVISOR_TEMPLATES])
  const appliedRoomId = ref<string | null>(null)
  const appliedAdvisorId = ref<string | null>(null)
  const searchQuery = ref('')
  // 弹性条款门控：默认关。覆盖层本身不因开关关闭而删除，仅隐藏编辑入口/拒绝写入。
  const builtinEditEnabled = ref(false)
  const overrides = ref<Record<string, Partial<RoomTemplate>>>({})

  // ---- 持久化 ----
  function loadPersisted() {
    const saved = getKV<RoomTemplate[]>(TEMPLATE_STORAGE_KEY, [])
    if (saved.length > 0) {
      // 合并内置模板 + 用户自定义（按 id 去重）
      const builtinIds = new Set(templates.value.map(t => t.id))
      for (const t of saved) {
        if (!builtinIds.has(t.id)) {
          templates.value.push(t)
          builtinIds.add(t.id)
        }
      }
    }
    // 弹性条款：读取开关与内置覆盖层，把用户改动叠加到内置项上（不改出厂常量）。
    builtinEditEnabled.value = getKV<boolean>(BUILTIN_EDIT_KEY, false) === true
    const savedOverrides = getKV<Record<string, Partial<RoomTemplate>>>(OVERRIDES_KEY, {})
    if (savedOverrides && typeof savedOverrides === 'object') {
      overrides.value = savedOverrides
      templates.value = templates.value.map(t => isBuiltin(t.id) ? applyOverride(t, savedOverrides[t.id]) : t)
    }
    appliedRoomId.value = getKV<string | null>(APPLIED_ROOM_KEY, null)
    appliedAdvisorId.value = getKV<string | null>(APPLIED_ADVISOR_KEY, null)
  }

  function persist() {
    const userTemplates = templates.value.filter(t => !isBuiltin(t.id))
    setKV(TEMPLATE_STORAGE_KEY, userTemplates)
    setKV(APPLIED_ROOM_KEY, appliedRoomId.value)
    setKV(APPLIED_ADVISOR_KEY, appliedAdvisorId.value)
    setKV(OVERRIDES_KEY, overrides.value)
    setKV(BUILTIN_EDIT_KEY, builtinEditEnabled.value)
  }

  // ---- 计算属性 ----
  function matchesSearch(t: RoomTemplate): boolean {
    return searchMarket([t], searchQuery.value, TEMPLATE_SEARCH_FIELDS).length > 0
  }

  const roomTemplates = computed(() =>
    templates.value.filter(t => t.type === 'room' && matchesSearch(t))
  )
  const advisorTemplates = computed(() =>
    templates.value.filter(t => t.type === 'advisor' && matchesSearch(t))
  )
  const totalCount = computed(() => templates.value.length)
  const roomCount = computed(() => templates.value.filter(t => t.type === 'room').length)
  const advisorCount = computed(() => templates.value.filter(t => t.type === 'advisor').length)
  const userTemplates = computed(() => templates.value.filter(t => !isBuiltin(t.id)))

  const filteredTemplates = computed(() =>
    searchMarket(templates.value, searchQuery.value, TEMPLATE_SEARCH_FIELDS)
  )

  // ---- 操作 ----

  /** 添加模板 */
  function addTemplate(tmpl: RoomTemplate): boolean {
    if (templates.value.some(t => t.id === tmpl.id)) return false
    templates.value.push(tmpl)
    persist()
    return true
  }

  /** 删除模板（仅允许删除用户自定义的） */
  function removeTemplate(id: string): boolean {
    if (isBuiltin(id)) return false
    const idx = templates.value.findIndex(t => t.id === id)
    if (idx === -1) return false
    templates.value.splice(idx, 1)
    if (appliedRoomId.value === id) appliedRoomId.value = null
    if (appliedAdvisorId.value === id) appliedAdvisorId.value = null
    persist()
    return true
  }

  /** 更新模板（仅允许更新用户自定义的） */
  function updateTemplate(id: string, updates: Partial<Pick<RoomTemplate, 'name' | 'description' | 'tags' | 'data'>>): boolean {
    const tmpl = templates.value.find(t => t.id === id)
    if (!tmpl || isBuiltin(id)) return false
    Object.assign(tmpl, updates)
    persist()
    return true
  }

  /** 应用模板 */
  function applyTemplate(id: string): boolean {
    const tmpl = templates.value.find(t => t.id === id)
    if (!tmpl) return false
    if (tmpl.type === 'room') {
      appliedRoomId.value = id
    } else {
      appliedAdvisorId.value = id
    }
    persist()
    return true
  }

  /** 取消应用 */
  function unapplyTemplate(id: string): boolean {
    if (appliedRoomId.value === id) {
      appliedRoomId.value = null
      persist()
      return true
    }
    if (appliedAdvisorId.value === id) {
      appliedAdvisorId.value = null
      persist()
      return true
    }
    return false
  }

  /** 导出模板为文件 */
  function exportTemplate(id: string): boolean {
    const tmpl = templates.value.find(t => t.id === id)
    if (!tmpl) return false
    const share = toShareFormat(tmpl)
    downloadTemplate(share)
    return true
  }

  /** 从分享格式导入模板 */
  function importShareFormat(share: import('./types').TemplateShareFormat): RoomTemplate | null {
    const id = share.id || `imported-${Date.now()}`
    if (templates.value.some(t => t.id === id)) return null
    const tmpl: RoomTemplate = {
      id,
      name: share.name,
      description: share.description,
      author: share.author,
      version: '1.0.0',
      type: share.type,
      data: share.data,
      tags: share.tags,
      createdAt: share.createdAt || new Date().toISOString(),
    }
    templates.value.push(tmpl)
    persist()
    return tmpl
  }

  /** 创建新模板 */
  function createTemplate(input: {
    name: string
    description: string
    type: 'room' | 'advisor'
    tags: string[]
    data: Record<string, any>
  }): RoomTemplate {
    const tmpl: RoomTemplate = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name,
      description: input.description,
      author: '心流工坊用户',
      version: '1.0.0',
      type: input.type,
      data: input.data,
      tags: input.tags,
      createdAt: new Date().toISOString(),
    }
    templates.value.push(tmpl)
    persist()
    return tmpl
  }

  /** 搜索 */
  function setSearch(query: string) {
    searchQuery.value = query
  }

  // ---- 弹性条款：内置模板可编辑（默认关，覆盖层持久化，可恢复默认） ----

  /** 编辑内置项开关（默认 false）；关闭不影响已存覆盖层，仅拒绝新的编辑写入 */
  function isBuiltinEditEnabled(): boolean {
    return builtinEditEnabled.value
  }
  function setBuiltinEditEnabled(v: boolean) {
    builtinEditEnabled.value = v === true
    setKV(BUILTIN_EDIT_KEY, builtinEditEnabled.value)
  }

  /**
   * 编辑内置模板：写入覆盖层（不改动 BUILTIN 常量），并即时叠加到内存中的模板项。
   * 受开关门控——关闭时返回 false（零行为变化）。
   */
  function updateBuiltinTemplate(
    id: string,
    updates: Partial<Pick<RoomTemplate, 'name' | 'description' | 'tags' | 'data'>>,
  ): boolean {
    if (!builtinEditEnabled.value || !isBuiltin(id)) return false
    const builtin = builtinById(id)
    if (!builtin) return false
    // 只保留白名单字段，data 与出厂 data 浅合并，避免写入非法结构
    const ov: Partial<RoomTemplate> = {}
    if (typeof updates.name === 'string') ov.name = updates.name
    if (typeof updates.description === 'string') ov.description = updates.description
    if (Array.isArray(updates.tags)) ov.tags = updates.tags
    if (updates.data && typeof updates.data === 'object') ov.data = { ...builtin.data, ...updates.data }
    overrides.value = { ...overrides.value, [id]: ov }
    const idx = templates.value.findIndex(t => t.id === id)
    if (idx !== -1) templates.value[idx] = applyOverride(builtin, ov)
    persist()
    return true
  }

  /** 恢复内置模板出厂默认：删除覆盖项，还原常量 */
  function resetBuiltinTemplate(id: string): boolean {
    if (!builtinEditEnabled.value || !isBuiltin(id)) return false
    const builtin = builtinById(id)
    if (!builtin) return false
    const next = { ...overrides.value }
    delete next[id]
    overrides.value = next
    const idx = templates.value.findIndex(t => t.id === id)
    if (idx !== -1) templates.value[idx] = { ...builtin }
    persist()
    return true
  }

  /** 查询某内置项是否已有用户覆盖（供视图显示"恢复默认"按钮） */
  function hasOverride(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(overrides.value, id)
  }

  // ---- 初始化 ----
  loadPersisted()

  return {
    templates,
    appliedRoomId,
    appliedAdvisorId,
    searchQuery,
    roomTemplates,
    advisorTemplates,
    totalCount,
    roomCount,
    advisorCount,
    userTemplates,
    filteredTemplates,
    addTemplate,
    removeTemplate,
    updateTemplate,
    applyTemplate,
    unapplyTemplate,
    exportTemplate,
    importShareFormat,
    createTemplate,
    setSearch,
    isBuiltin,
    builtinEditEnabled,
    isBuiltinEditEnabled,
    setBuiltinEditEnabled,
    updateBuiltinTemplate,
    resetBuiltinTemplate,
    hasOverride,
  }
})

// ============================================================
// 视图数据层 · 顾问人设/语气（替代 TemplateMarket.vue 的裸 storage 调用）
// ============================================================
export { useTemplateMarket } from './template-market'