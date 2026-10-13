import { describe, it, expect, beforeEach } from 'vitest'
import { resolveClassicalVerb } from '../morphology-langs'
import {
  resolutionToFlashcardBack,
  vocabEntryToFlashcardBack,
  getPushedForms,
  isPushedToReview,
  pushVocabToReview,
  MORPH_REVIEW_DECK,
} from '../morphology-srs'
import { invalidateCache } from '../../engine/storage/core'
import type { MorphVocabEntry } from '../morphology-vocab'

// ⚠️ 测试隔离：localStorage.clear() 只清磁盘、不清 engine/storage 内存 _schemaCache，
// 故每次清缓存 invalidateCache()，与 Phase C 同款坑。
beforeEach(() => {
  localStorage.clear()
  invalidateCache()
})

function makeEntry(form: string): MorphVocabEntry {
  const res = resolveClassicalVerb(form, 'greek')!
  return {
    id: `t_${form}`,
    form,
    hint: 'greek',
    resolutions: [res],
    savedAt: new Date().toISOString(),
  }
}

describe('resolutionToFlashcardBack', () => {
  it('拼出「语言 · 引用形（原形）· 形态标签」可读文本', () => {
    const res = resolveClassicalVerb('esti', 'greek')
    expect(res).not.toBeNull()
    const back = resolutionToFlashcardBack(res!)
    expect(back).toContain('古希腊语')
    expect(back).toContain('εἰμί')
    expect(back).toContain('·')
  })
})

describe('vocabEntryToFlashcardBack', () => {
  it('一形多解合并为多行卡背', () => {
    const res = resolveClassicalVerb('esti', 'greek')!
    const entry: MorphVocabEntry = {
      id: 't_multi',
      form: 'esti',
      hint: 'greek',
      resolutions: [res, res],
      savedAt: new Date().toISOString(),
    }
    const back = vocabEntryToFlashcardBack(entry)
    expect(back.split('\n').length).toBe(2)
  })

  it('无解读时回退为 form', () => {
    const entry: MorphVocabEntry = {
      id: 't_empty',
      form: 'xyz',
      savedAt: new Date().toISOString(),
      resolutions: [],
    }
    expect(vocabEntryToFlashcardBack(entry)).toBe('xyz')
  })
})

describe('pushVocabToReview', () => {
  it('首次推入建卡，重复推入不建新卡', () => {
    const entry = makeEntry('esti')
    expect(isPushedToReview('esti')).toBe(false)
    const card = pushVocabToReview(entry)
    expect(card).not.toBeNull()
    expect(card!.deck).toBe(MORPH_REVIEW_DECK)
    expect(card!.front).toBe('esti')
    expect(isPushedToReview('esti')).toBe(true)

    const before = getPushedForms().length
    pushVocabToReview(entry) // 重复推入应跳过
    expect(getPushedForms().length).toBe(before)
  })

  it('空 form 不建卡', () => {
    const entry: MorphVocabEntry = {
      id: 't_blank',
      form: '',
      savedAt: new Date().toISOString(),
      resolutions: [],
    }
    expect(pushVocabToReview(entry)).toBeNull()
  })
})
