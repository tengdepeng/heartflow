// ============================================================
// P1-5 · 逻辑文件树 / 目录浏览（只展示自有产物的三级目录树）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import {
  buildLogicalFileTree,
  classifyEntry,
  collectLeafKeys,
  deleteLogicalKeys,
  entryTypeOf,
  exportLogicalKeys,
  filterFileTree,
  formatBytes,
  readLocalLogicalEntries,
} from '../logical-file-tree'

beforeEach(() => clearAll())

describe('逻辑目录树纯函数', () => {
  it('按模块 → 条目类型 → 条目三级构建，计数与真实键一致', () => {
    const tree = buildLogicalFileTree([
      { key: 'hf:note:content:n1', size: 100, category: 'kv' },
      { key: 'hf:note:content:n2', size: 200, category: 'kv' },
      { key: 'hf:note:meta:n1', size: 50, category: 'kv' },
      { key: 'hf:anchor:photo_enhance', size: 500, category: 'media' },
      { key: 'hf:unknown:x', size: 999, category: 'kv' },
    ])
    expect(tree).toHaveLength(2)
    const note = tree.find(n => n.id === 'note')!
    expect(note.count).toBe(3)
    expect(note.size).toBe(350)
    expect(note.children.map(c => c.label).sort()).toEqual(['content', 'meta'])
    expect(collectLeafKeys(note)).toHaveLength(3)
    expect(entryTypeOf('hf:note:content:n1', 'hf:note')).toBe('content')
    expect(classifyEntry('hf:anchor:photo_enhance')).toBe('media')
    expect(classifyEntry('hf:note:backup_2026')).toBe('export')
    expect(classifyEntry('hf:note:content')).toBe('kv')
    expect(formatBytes(2048)).toBe('2.0KB')
  })

  it('过滤保留命中路径的祖先链', () => {
    const tree = buildLogicalFileTree([{ key: 'hf:note:content:n1', size: 10, category: 'kv' }])
    const filtered = filterFileTree(tree, 'n1')
    expect(filtered).toHaveLength(1)
    expect(filtered[0].children[0].children[0].key).toBe('hf:note:content:n1')
    expect(filterFileTree(tree, '不存在')).toHaveLength(0)
  })
})

describe('本地产物读写边界', () => {
  it('读取真实 KV 条目，批量导出与删除同步一致', () => {
    storage.setKV('hf:note:content:n1', { text: '笔记一' })
    storage.setKV('hf:goal:goal:g1', { name: '目标一' })
    const entries = readLocalLogicalEntries()
    expect(entries.some(e => e.key === 'hf:note:content:n1')).toBe(true)
    expect(entries.some(e => e.key === 'hf:goal:goal:g1')).toBe(true)
    expect(entries.some(e => e.key === 'hf:unknown:x')).toBe(false)

    const exported = exportLogicalKeys(['hf:note:content:n1'], 'test.json')
    expect(exported['hf:note:content:n1']).toEqual({ text: '笔记一' })
    expect(deleteLogicalKeys(['hf:note:content:n1'])).toBe(1)
    expect(readLocalLogicalEntries().some(e => e.key === 'hf:note:content:n1')).toBe(false)
    expect(storage.getKV('hf:goal:goal:g1', null)).toEqual({ name: '目标一' })
  })
})
