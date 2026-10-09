// ============================================================
// 谷子典 · 本地字典整合引擎测试
// ============================================================
import { describe, expect, it } from 'vitest'
import { lookupGuzidian, GUZIDIAN_NAME } from './guzidian'
import { READER_LOOKUP_MODES, supportedLookupModes } from './hanzi/lookup'
import type { HanziEntry } from './hanzi/hanzi-data'
import type { DictEntry } from '../stores/dictionary'

const sampleHanzi: HanziEntry[] = [
  { char: '心', pinyin: 'xīn', noTone: 'xin', initial: 'x', radical: '心', radicalStrokes: 4, strokes: 4, structure: '象形', meaning: '心脏；内心', words: ['中心', '心理'] },
  { char: '流', pinyin: 'liú', noTone: 'liu', initial: 'l', radical: '氵', radicalStrokes: 3, strokes: 10, structure: '形声', meaning: '流动', words: ['水流', '心流'] },
]

const samplePersonal: DictEntry[] = [
  { id: 'a', word: '心流', definition: '完全沉浸的状态', category: '心理', createdAt: '2026-01-01' },
  { id: 'b', word: 'Flow', definition: '流动', category: '', createdAt: '2026-01-01' },
]

describe('谷子典 · 整合引擎', () => {
  it('GUZIDIAN_NAME 为 谷子典', () => {
    expect(GUZIDIAN_NAME).toBe('谷子典')
  })

  it('空查询返回空结果且不报错', () => {
    const r = lookupGuzidian('', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(r.matched).toBe(false)
    expect(r.hanzi).toHaveLength(0)
    expect(r.personal).toHaveLength(0)
  })

  it('中文查询命中 CJK 查字', () => {
    const r = lookupGuzidian('心', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(r.hanzi.length).toBeGreaterThan(0)
    expect(r.hanzi[0].char).toBe('心')
    expect(r.hanzi[0].meaning).toContain('心脏')
  })

  it('英文查询返回词根洞察（数组）', () => {
    const r = lookupGuzidian('unbelievable', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(Array.isArray(r.wordRoots)).toBe(true)
  })

  it('个人词库按词命中（中英文均可）', () => {
    const r = lookupGuzidian('flow', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(r.personal.some((p) => p.word === '心流' || p.word === 'Flow')).toBe(true)
  })

  it('个人词库按释义命中', () => {
    const r = lookupGuzidian('沉浸', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(r.personal.some((p) => p.word === '心流')).toBe(true)
  })

  it('无命中时 matched 为 false', () => {
    const r = lookupGuzidian('123', { hanziDb: sampleHanzi, personal: samplePersonal })
    expect(r.matched).toBe(false)
  })
})

describe('多维查字元数据', () => {
  it('READER_LOOKUP_MODES 含 7 入口，其中 5 个已有本地引擎', () => {
    expect(READER_LOOKUP_MODES).toHaveLength(7)
    expect(supportedLookupModes()).toHaveLength(5)
    expect(READER_LOOKUP_MODES.map((m) => m.id)).toEqual([
      'pinyin', 'radical', 'stroke', 'keyword', 'handwriting', 'voice', 'photo',
    ])
  })
})
