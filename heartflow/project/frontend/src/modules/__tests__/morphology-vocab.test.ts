// ============================================================
// 生词本存储模块单测（Phase B）
// 验证：增 / 列 / 按 form 去重 / 按 id 删 / 判定。纯本地 kvStore，零网络。
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import {
  getVocab,
  addVocabEntry,
  removeVocabEntry,
  isInVocab,
} from '../morphology-vocab'
import { invalidateCache } from '../../engine/storage/core'
import type { ClassicalVerbResolution } from '../morphology-langs'

const fakeRes: ClassicalVerbResolution = {
  language: 'greek',
  analysis: {
    citation: 'εἰμί',
    lemma: 'εἰμί',
    mood: 'ind',
    voice: 'act',
    tense: 'pres',
    person: '3',
    number: 'sg',
    gender: undefined,
  } as any,
  citation: 'εἰμί',
  lemma: 'εἰμί',
  label: '陈述·主动·现在·3',
}

beforeEach(() => {
  localStorage.clear()
  invalidateCache()
})

describe('生词本存储', () => {
  it('初始为空数组', () => {
    expect(getVocab()).toEqual([])
  })

  it('addVocabEntry 写入并可读取，保留全部解析候选', () => {
    addVocabEntry('esti', undefined, [fakeRes])
    const list = getVocab()
    expect(list).toHaveLength(1)
    expect(list[0].form).toBe('esti')
    expect(list[0].resolutions).toEqual([fakeRes])
  })

  it('同一 form 去重：再次 add 不新增，仅就地更新 hint/resolutions/savedAt', () => {
    addVocabEntry('esti', undefined, [fakeRes])
    const second = addVocabEntry('esti', 'greek', [fakeRes])
    const list = getVocab()
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe(second.id)
    expect(list[0].hint).toBe('greek')
  })

  it('removeVocabEntry 按 id 删除，不影响其他条目', () => {
    const e = addVocabEntry('esti', undefined, [fakeRes])
    addVocabEntry('asmyasti', undefined, [fakeRes])
    removeVocabEntry(e.id)
    const list = getVocab()
    expect(list).toHaveLength(1)
    expect(list[0].form).toBe('asmyasti')
  })

  it('isInVocab 判定', () => {
    expect(isInVocab('esti')).toBe(false)
    addVocabEntry('esti', undefined, [fakeRes])
    expect(isInVocab('esti')).toBe(true)
  })
})
