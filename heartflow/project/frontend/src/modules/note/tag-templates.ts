// 思绪书房 · 标签组合模板（纯函数，默认收起、不自动改已有标签）
// 借鉴：音乐标签「标签模板 —— 预设常用标签组合」
export const TAG_TEMPLATES_KEY = 'hf:note:tag_templates'

export interface TagTemplate {
  id: string
  name: string
  tags: string[]
  builtin?: boolean
}

export const BUILTIN_TAG_TEMPLATES: TagTemplate[] = [
  { id: 'builtin_reading', name: '阅读摘录', tags: ['阅读', '摘录', '待复盘'], builtin: true },
  { id: 'builtin_journal', name: '每日复盘', tags: ['日记', '复盘', '心情'], builtin: true },
  { id: 'builtin_action', name: '行动清单', tags: ['待办', '计划', '本周'], builtin: true },
  { id: 'builtin_idea', name: '灵感速记', tags: ['灵感', '待整理'], builtin: true },
]

const cleanTags = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const t = item.trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

/** 归一化自定义模板列表；过滤非法项与空标签模板，内置项不接受外部覆盖 */
export function normalizeTagTemplates(raw: unknown): TagTemplate[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: TagTemplate[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.name !== 'string' || !r.name.trim()) continue
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `custom_${r.name.trim()}`
    if (seen.has(id) || id.startsWith('builtin_')) continue
    const tags = cleanTags(r.tags)
    if (!tags.length) continue
    seen.add(id)
    out.push({ id, name: r.name.trim(), tags })
  }
  return out
}

/** 合并模板标签到已有标签（去重、不改入参） */
export function applyTagTemplate(existing: string[], template?: TagTemplate): string[] {
  const out = cleanTags(existing)
  if (!template) return out
  const seen = new Set(out)
  for (const t of cleanTags(template.tags)) {
    if (!seen.has(t)) { seen.add(t); out.push(t) }
  }
  return out
}

/** 新增或按名称覆盖自定义模板；空标签不落库 */
export function upsertTagTemplate(list: TagTemplate[], name: string, tags: string[]): TagTemplate[] {
  const cleanName = name.trim()
  const clean = cleanTags(tags)
  if (!cleanName || !clean.length) return list ? [...list] : []
  const rest = (list || []).filter(t => t.id !== 'builtin_' && t.name !== cleanName)
  return [...rest, { id: `custom_${cleanName}`, name: cleanName, tags: clean }]
}

/** 仅删除自定义模板；内置模板不可删 */
export function removeTagTemplate(list: TagTemplate[], id: string): TagTemplate[] {
  return (list || []).filter(t => !(t.id === id && !t.builtin))
}

export function allTagTemplates(custom: TagTemplate[]): TagTemplate[] {
  return [...BUILTIN_TAG_TEMPLATES, ...normalizeTagTemplates(custom)]
}
