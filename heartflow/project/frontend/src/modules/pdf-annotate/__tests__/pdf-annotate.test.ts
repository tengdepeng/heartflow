// pdf-annotate 模块单测（happy-dom 无 IndexedDB，故不测 importPdf，只测 KV 批注逻辑 + 脏数据哨兵 + 格式化）
import { describe, it, expect, beforeEach } from 'vitest'
import {
  addAnnotation,
  removeAnnotation,
  updateAnnotation,
  listAnnotations,
  formatBytes,
} from '../index'

const DOC = 'test_doc_unit'

beforeEach(() => {
  // 清空该文档批注，避免测试间串味
  // listAnnotations 读 KV，这里直接绕过：用 removeAnnotation 逐条清
  for (const a of listAnnotations(DOC)) removeAnnotation(DOC, a.id)
})

describe('pdf-annotate 批注 CRUD', () => {
  it('addAnnotation 矩形后可在列表取到，且补齐 id/createdAt', () => {
    const a = addAnnotation(DOC, {
      kind: 'rect',
      page: 2,
      x: 0.1,
      y: 0.2,
      w: 0.3,
      h: 0.15,
      color: '#ffd54f',
    })
    expect(a.id).toBeTruthy()
    expect(a.createdAt).toBeGreaterThan(0)
    const list = listAnnotations(DOC)
    expect(list.length).toBe(1)
    expect(list[0].kind).toBe('rect')
  })

  it('addAnnotation 便签后文本可读', () => {
    addAnnotation(DOC, { kind: 'note', page: 1, x: 0.5, y: 0.5, color: '#80d8ff', text: '重点' })
    const list = listAnnotations(DOC)
    const note = list.find((x) => x.kind === 'note')
    expect(note).toBeTruthy()
    if (note && note.kind === 'note') expect(note.text).toBe('重点')
  })

  it('removeAnnotation 删除指定条目', () => {
    const a = addAnnotation(DOC, { kind: 'rect', page: 1, x: 0, y: 0, w: 0.1, h: 0.1, color: '#fff' })
    expect(listAnnotations(DOC).length).toBe(1)
    removeAnnotation(DOC, a.id)
    expect(listAnnotations(DOC).length).toBe(0)
  })

  it('updateAnnotation 仅改补丁字段', () => {
    const a = addAnnotation(DOC, { kind: 'note', page: 1, x: 0.1, y: 0.1, color: '#fff', text: '旧' })
    const next = updateAnnotation(DOC, a.id, { text: '新' } as any)
    const found = next.find((x) => x.id === a.id)
    expect(found).toBeTruthy()
    if (found && found.kind === 'note') expect(found.text).toBe('新')
    // 其余字段不变
    expect(found?.page).toBe(1)
  })

  it('坐标越界被 clamp 到 [0,1]（脏数据哨兵）', () => {
    addAnnotation(DOC, { kind: 'rect', page: 1, x: -2, y: 5, w: 3, h: -1, color: '#fff' })
    const list = listAnnotations(DOC)
    const r = list[0]
    if (r && r.kind === 'rect') {
      expect(r.x).toBe(0)
      expect(r.y).toBe(1)
      expect(r.w).toBe(1)
      expect(r.h).toBe(0)
    } else {
      throw new Error('rect 未写入')
    }
  })
})

describe('pdf-annotate 格式化', () => {
  it('formatBytes 边界', () => {
    expect(formatBytes(0)).toBe('0 KB')
    expect(formatBytes(1023)).toBe('1 KB')
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB')
    expect(formatBytes(-1)).toBe('0 KB')
  })
})
