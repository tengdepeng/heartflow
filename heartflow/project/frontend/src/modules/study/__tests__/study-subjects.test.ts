// ============================================================
// 思绪书房 · 学科中枢 + 资料登记 单测（OCTA 对标候选 A + B）
// ⚠️ 存储隔离铁律：beforeEach 必须 invalidateCache()——localStorage.clear()
//    只清磁盘不清 engine/storage/core.ts 的内存 _schemaCache，否则上个用例
//    末尾的读操作会把旧数据漏进下个用例。
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import { getKV } from '../../../engine/storage/kv'
import {
  addSubject,
  renameSubject,
  removeSubject,
  addMaterial,
  assignMaterial,
  removeMaterial,
  materialsOf,
  detectMaterialKind,
  isTextMaterial,
  getSubjects,
  getMaterials,
  subjectStats,
  STUDY_SUBJECT_COLORS,
  resetStudySubjects,
  type StudyMaterialKind,
} from '../subjects'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  // ⚠️ subjects/materials 是模块级 ref，首次 import 时已从 storage 初始化；
  // 替换 localStorage 不会重新初始化 ref，必须显式清零否则跨用例累积污染。
  resetStudySubjects()
})

describe('思绪书房 · 学科中枢 + 学习资料登记（OCTA 候选 A+B）', () => {
  it('detectMaterialKind 按扩展名本地判定（不联网探测）', () => {
    expect(detectMaterialKind('讲义.pdf')).toBe('pdf')
    expect(detectMaterialKind('笔记.md')).toBe('markdown')
    expect(detectMaterialKind('词表.csv')).toBe('csv')
    expect(detectMaterialKind('纯文本.txt')).toBe('text')
    expect(detectMaterialKind('截图.png')).toBe('image')
    expect(detectMaterialKind('数据.json')).toBe('text')
    // 无扩展名 / 未知扩展名 → other
    expect(detectMaterialKind('README')).toBe('other')
    expect(detectMaterialKind('archive.zip')).toBe('other')
  })

  it('isTextMaterial 只有文本类留正文，二进制类只登记元数据', () => {
    const textKinds: StudyMaterialKind[] = ['text', 'markdown', 'csv']
    for (const k of textKinds) expect(isTextMaterial(k)).toBe(true)
    for (const k of ['image', 'pdf', 'other'] as StudyMaterialKind[]) {
      expect(isTextMaterial(k)).toBe(false)
    }
  })

  it('addSubject 建学科并自动配色（本地固定调色板内循环取）', () => {
    const a = addSubject('古希腊语')
    const b = addSubject('梵语')
    expect(a.name).toBe('古希腊语')
    expect(b.name).toBe('梵语')
    expect(STUDY_SUBJECT_COLORS).toContain(a.color)
    expect(STUDY_SUBJECT_COLORS).toContain(b.color)
    expect(getSubjects()).toHaveLength(2)
  })

  it('addSubject 学科名去重（同名自动加序号，对应「各目标唯一命名」）', () => {
    expect(addSubject('历史').name).toBe('历史')
    expect(addSubject('历史').name).toBe('历史 2')
    expect(addSubject('历史').name).toBe('历史 3')
  })

  it('renameSubject 重命名同样去重，且排除自身', () => {
    const a = addSubject('数学')
    addSubject('物理')
    // 改成物理 → 应让位为「物理 2」，不撞已有物理
    expect(renameSubject(a.id, '物理')?.name).toBe('物理 2')
    // 改成自身同名不应变成「数学 2」（excludeId 生效）
    expect(renameSubject(a.id, '数学')?.name).toBe('数学')
  })

  it('removeSubject 只解绑资料，不删资料本身（资料回到未归类）', () => {
    const sub = addSubject('解剖学')
    const mat = addMaterial({ name: '讲义.pdf', subjectId: sub.id })
    expect(materialsOf(sub.id)).toHaveLength(1)
    removeSubject(sub.id)
    // 学科消失
    expect(getSubjects()).toHaveLength(0)
    // 资料仍在，只是 subjectId 变 null
    expect(getMaterials()).toHaveLength(1)
    expect(getMaterials()[0].subjectId).toBeNull()
    expect(getMaterials()[0].name).toBe('讲义.pdf')
    expect(mat.id).not.toBe('')
  })

  it('addMaterial 登记资料并按本地日历日打导入日期（非 UTC 键）', () => {
    const m = addMaterial({ name: '词汇表.csv', size: 1024, content: 'a,b\n1,2' })
    expect(m.kind).toBe('csv')
    expect(m.size).toBe(1024)
    // 文本类保留正文
    expect(m.content).toBe('a,b\n1,2')
    expect(m.subjectId).toBeNull()
    expect(m.noteId).toBeNull()
    // importedOn 形如 YYYY-MM-DD，且不含 UTC 痕迹（T 之后无内容）
    expect(m.importedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(m.importedOn).not.toContain('T')
  })

  it('addMaterial 二进制类不保存正文（避免大二进制进 kv 单键）', () => {
    const pdf = addMaterial({ name: '讲义.pdf', size: 999999, content: '不该留存' })
    expect(pdf.kind).toBe('pdf')
    expect(pdf.content).toBeUndefined()
    const png = addMaterial({ name: '图.png', size: 2048 })
    expect(png.content).toBeUndefined()
  })

  it('addMaterial 空文件名回落「未命名资料」（边界）', () => {
    expect(addMaterial({ name: '   ' }).name).toBe('未命名资料')
  })

  it('assignMaterial 移动归属 / 移回未归类', () => {
    const sub = addSubject('数学')
    const m = addMaterial({ name: '讲义.md', subjectId: null })
    expect(materialsOf(null)).toHaveLength(1)
    assignMaterial(m.id, sub.id)
    expect(materialsOf(sub.id)).toHaveLength(1)
    expect(materialsOf(null)).toHaveLength(0)
    // 移回未归类
    assignMaterial(m.id, null)
    expect(materialsOf(null)).toHaveLength(1)
    expect(materialsOf(sub.id)).toHaveLength(0)
  })

  it('removeMaterial 删除资料', () => {
    const m = addMaterial({ name: '临时.txt' })
    expect(getMaterials()).toHaveLength(1)
    removeMaterial(m.id)
    expect(getMaterials()).toHaveLength(0)
  })

  it('materialsOf 传 null 取未归类（OCTA inbox 语义）', () => {
    const sub = addSubject('化学')
    addMaterial({ name: 'a.txt', subjectId: sub.id })
    addMaterial({ name: 'b.txt', subjectId: null })
    expect(materialsOf(sub.id).map((m) => m.name)).toEqual(['a.txt'])
    expect(materialsOf(null).map((m) => m.name)).toEqual(['b.txt'])
  })

  it('subjectStats 统计各学科资料数与最近导入日；inbox 独立成桶', () => {
    const s1 = addSubject('线性代数')
    addMaterial({ name: 'x.pdf', subjectId: s1.id })
    addMaterial({ name: 'y.txt', subjectId: s1.id, content: 'hi' })
    addMaterial({ name: 'z.txt' }) // 未归类
    const noteMap = new Map([[s1.id, ['note_1', 'note_2']]])
    const stats = subjectStats(noteMap)
    expect(stats.get(s1.id)?.materials).toBe(2)
    expect(stats.get(s1.id)?.notes).toBe(2)
    expect(stats.get(s1.id)?.lastImportedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // 未归类资料进 __inbox__ 桶
    expect(stats.get('__inbox__')?.materials).toBe(1)
    // 没有资料的学科不出现在 inbox（inbox 仅在有内容时建）
    expect(stats.has('__inbox__')).toBe(true)
  })

  it('subjectStats 无未归类资料时不建 inbox 空桶（不虚增）', () => {
    const s1 = addSubject('天体物理')
    addMaterial({ name: 'q.pdf', subjectId: s1.id })
    const stats = subjectStats(new Map())
    expect(stats.has('__inbox__')).toBe(false)
    expect(stats.get(s1.id)?.materials).toBe(1)
    expect(stats.get(s1.id)?.notes).toBe(0)
  })

  it('存储往返：科目与资料均落盘正确 JSON（验证 save/load 真写盘）', () => {
    addSubject('解剖学')
    addMaterial({ name: '讲义.md', content: '内容' })
    // ⚠️ 存储是单键全量写：业务键序列化在单一 `heartflow:storage` 键内，
    // 顶层 localStorage.getItem('hf:study_subjects') 必然为 null（kv.ts 注释同此）。
    // 正确口径是经 getKV 读回。
    const rawSubjects = getKV<string>('hf:study_subjects', '')
    const rawMaterials = getKV<string>('hf:study_materials', '')
    expect(rawSubjects).toBeTruthy()
    expect(rawMaterials).toBeTruthy()
    expect(JSON.parse(rawSubjects)).toHaveLength(1)
    expect(JSON.parse(rawSubjects)[0].name).toBe('解剖学')
    const parsed = JSON.parse(rawMaterials) as { content?: string; kind: string }[]
    expect(parsed).toHaveLength(1)
    expect(parsed[0].kind).toBe('markdown')
    expect(parsed[0].content).toBe('内容')
  })

  it('边界：删除不存在的 id / 移动不存在的 id 不抛错（静默 no-op）', () => {
    expect(() => removeSubject('subj_not_exist')).not.toThrow()
    expect(() => removeMaterial('mat_not_exist')).not.toThrow()
    expect(assignMaterial('mat_not_exist', null)).toBeNull()
    expect(renameSubject('subj_not_exist', 'x')).toBeNull()
  })
})