// ============================================================
// 思绪书房 · 学科中枢 + 学习资料登记（OCTA 对标候选 A + B）
// 来源：规划文档「OCTA跨房间专题-市面对标台账-2026-10-13.md」§五 P0。
// 对标 octa: Study Notes 的「Share Sheet 一键导入」与「Subject 文件夹 = 学习中枢」，
//   本地等价实现：文件选择器导入（纯本地读取，不联网）+ 学科文件夹分组。
// 宪法红线：全本地静态数据，绝不联网、不硬编码密钥；不引入云端 AI。
// 存储：独立 kvKey（hf:study_subjects / hf:study_materials），与笔记正文同源、可重建，
//   删除学科不删笔记（笔记归属由 subjectId 单向引用，删除即解绑）。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

const SUBJECTS_KEY = 'hf:study_subjects'
const MATERIALS_KEY = 'hf:study_materials'

/** 学科（OCTA Subject 文件夹的本地等价：聚合材料 + 笔记 + 截止日） */
export interface StudySubject {
  id: string
  /** 学科名（唯一，OCTA 强调「各目标唯一命名便于回想」） */
  name: string
  /** 展示色（本地调色板键，非自由色值；保持超级自定义但不引入任意色） */
  color: string
  createdAt: string
  updatedAt: string
}

/** 学习资料（OCTA Share Sheet 导入的本地等价：仅登记元数据 + 本地文本内容） */
export interface StudyMaterial {
  id: string
  /** 所属学科 id（可空 = 未归类，对应 OCTA 的 inbox 语义） */
  subjectId: string | null
  /** 文件名或标题 */
  name: string
  /** 资料类型（由扩展名本地判定，不联网探测） */
  kind: StudyMaterialKind
  /** 文件体积（字节）；未知为 undefined */
  size?: number
  /** 文本类资料的正文（纯文本/CSV/Markdown 读取后留存；二进制类只留元数据） */
  content?: string
  /** 导入日期（本地日历日键 YYYY-MM-DD，非 UTC） */
  importedOn: string
  /** 归属笔记 id（可空 = 尚未转成笔记） */
  noteId?: string | null
}

/** 资料类型（按扩展名本地判定） */
export type StudyMaterialKind = 'text' | 'markdown' | 'csv' | 'image' | 'pdf' | 'other'

/** 学科可选色（本地固定调色板，避免引入自由色导致主题漂移） */
export const STUDY_SUBJECT_COLORS = [
  'amber',
  'jade',
  'slate',
  'plum',
  'rust',
  'teal',
] as const

const KIND_BY_EXT: Record<string, StudyMaterialKind> = {
  txt: 'text',
  text: 'text',
  md: 'markdown',
  markdown: 'markdown',
  csv: 'csv',
  json: 'text',
  log: 'text',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image',
  pdf: 'pdf',
}

/** 按文件名判定资料类型（本地查表，无扩展名归 other，不联网探测） */
export function detectMaterialKind(fileName: string): StudyMaterialKind {
  const m = /\.([a-z0-9]+)$/i.exec(fileName.trim())
  if (!m) return 'other'
  return KIND_BY_EXT[m[1].toLowerCase()] ?? 'other'
}

/** 文本类资料（正文可留存）的类型判定；二进制类只登记元数据 */
export function isTextMaterial(kind: StudyMaterialKind): boolean {
  return kind === 'text' || kind === 'markdown' || kind === 'csv'
}

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(storage.getKV<string>(key, JSON.stringify(fallback))) as T
  } catch {
    return fallback
  }
}

function save(key: string, data: unknown) {
  storage.setKV(key, JSON.stringify(data))
}

const subjects = ref<StudySubject[]>(load<StudySubject[]>(SUBJECTS_KEY, []))
const materials = ref<StudyMaterial[]>(load<StudyMaterial[]>(MATERIALS_KEY, []))

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

/** 学科名去重（同名时自动加序号，符合「各目标唯一命名」语义） */
function dedupeName(raw: string, excludeId?: string): string {
  const base = raw.trim() || '未命名学科'
  const taken = new Set(
    subjects.value.filter((s) => s.id !== excludeId).map((s) => s.name.toLowerCase()),
  )
  if (!taken.has(base.toLowerCase())) return base
  let i = 2
  while (taken.has(`${base} ${i}`.toLowerCase())) i++
  return `${base} ${i}`
}

/**
 * 学科列表（响应式 ref，组件请直接消费以获得 UI 自动刷新）。
 * ⚠️ 不要用 `getSubjects()` 的返回值当状态源——写操作是**整数组替换**，
 *    快照会与最新状态脱钩导致 UI 不刷新（与 advisor 幕僚球同类坑）。
 */
export function subjectsRef(): Ref<StudySubject[]> {
  return subjects
}

/** 资料列表（响应式 ref；说明同 subjectsRef） */
export function materialsRef(): Ref<StudyMaterial[]> {
  return materials
}

/** 学科列表快照（只读一次性取值，测试/脚本用；UI 请用 subjectsRef） */
export function getSubjects(): StudySubject[] {
  return subjects.value
}

/** 资料列表快照（只读一次性取值；UI 请用 materialsRef） */
export function getMaterials(): StudyMaterial[] {
  return materials.value
}

/** 新建学科（name 自动去重） */
export function addSubject(name: string, color?: string): StudySubject {
  const now = new Date().toISOString()
  const picked =
    color && (STUDY_SUBJECT_COLORS as readonly string[]).includes(color)
      ? color
      : STUDY_SUBJECT_COLORS[subjects.value.length % STUDY_SUBJECT_COLORS.length]
  const subject: StudySubject = {
    id: generateId('subj'),
    name: dedupeName(name),
    color: picked,
    createdAt: now,
    updatedAt: now,
  }
  subjects.value = [...subjects.value, subject]
  save(SUBJECTS_KEY, subjects.value)
  return subject
}

/** 重命名学科（name 自动去重；同色不变） */
export function renameSubject(id: string, name: string): StudySubject | null {
  let hit: StudySubject | null = null
  subjects.value = subjects.value.map((s) => {
    if (s.id !== id) return s
    hit = { ...s, name: dedupeName(name, id), updatedAt: new Date().toISOString() }
    return hit
  })
  save(SUBJECTS_KEY, subjects.value)
  return hit
}

/** 删除学科：只解绑其下资料（material.subjectId 置空），**不删资料本身** */
export function removeSubject(id: string): void {
  subjects.value = subjects.value.filter((s) => s.id !== id)
  materials.value = materials.value.map((m) => (m.subjectId === id ? { ...m, subjectId: null } : m))
  save(SUBJECTS_KEY, subjects.value)
  save(MATERIALS_KEY, materials.value)
}

/**
 * 登记学习资料（OCTA Share Sheet 的本地等价）。
 * - kind 由文件名本地判定，不联网探测；
 * - 文本类读入 content，二进制类只留元数据（避免把大二进制塞进 kv 单键）。
 */
export function addMaterial(input: {
  name: string
  size?: number
  content?: string
  subjectId?: string | null
}): StudyMaterial {
  const name = input.name.trim() || '未命名资料'
  const kind = detectMaterialKind(name)
  const material: StudyMaterial = {
    id: generateId('mat'),
    subjectId: input.subjectId ?? null,
    name,
    kind,
    size: input.size,
    content: isTextMaterial(kind) ? input.content : undefined,
    importedOn: getLocalDateKey(new Date()),
    noteId: null,
  }
  materials.value = [material, ...materials.value]
  save(MATERIALS_KEY, materials.value)
  return material
}

/** 把资料移到某学科（传 null = 移回未归类） */
export function assignMaterial(materialId: string, subjectId: string | null): StudyMaterial | null {
  let hit: StudyMaterial | null = null
  materials.value = materials.value.map((m) => {
    if (m.id !== materialId) return m
    hit = { ...m, subjectId }
    return hit
  })
  save(MATERIALS_KEY, materials.value)
  return hit
}

/** 删除资料 */
export function removeMaterial(materialId: string): void {
  materials.value = materials.value.filter((m) => m.id !== materialId)
  save(MATERIALS_KEY, materials.value)
}

/** 某学科下的资料（subjectId 传 null 取未归类） */
export function materialsOf(subjectId: string | null): StudyMaterial[] {
  return materials.value.filter((m) => m.subjectId === subjectId)
}

/**
 * 学科分组统计：每个学科的「资料数 / 关联笔记数 / 最近导入日」。
 * 笔记数由外部传入 id 集合（notes 属storage 层，本模块不直接依赖，避免循环导入）。
 */
export function subjectStats(noteIdsBySubject: Map<string, string[]>): Map<
  string,
  { materials: number; notes: number; lastImportedOn: string | null }
> {
  const out = new Map<string, { materials: number; notes: number; lastImportedOn: string | null }>()
  for (const s of subjects.value) {
    out.set(s.id, { materials: 0, notes: (noteIdsBySubject.get(s.id) ?? []).length, lastImportedOn: null })
  }
  const inbox: { materials: number; notes: number; lastImportedOn: string | null } = {
    materials: 0,
    notes: 0,
    lastImportedOn: null,
  }
  for (const m of materials.value) {
    const bucket = m.subjectId ? out.get(m.subjectId) : inbox
    if (!bucket) continue
    bucket.materials += 1
    if (!bucket.lastImportedOn || m.importedOn > bucket.lastImportedOn) {
      bucket.lastImportedOn = m.importedOn
    }
  }
  if (inbox.materials > 0) out.set('__inbox__', inbox)
  return out
}

/** 读取纯文本资料内容（供「转成笔记」用） */
export function materialContent(materialId: string): string | undefined {
  return materials.value.find((m) => m.id === materialId)?.content
}

/**
 * 重置内存状态（测试专用）。
 * 学科/资料是模块级 ref（与 note-links 同构），模块在首次 import 时即从 storage 初始化，
 * 之后替换 globalThis.localStorage 不会重新初始化 ref ⇒ 单测必须显式清零，
 * 否则跨用例共享同一份内存、出现累积污染。
 */
export function resetStudySubjects(): void {
  subjects.value = []
  materials.value = []
}