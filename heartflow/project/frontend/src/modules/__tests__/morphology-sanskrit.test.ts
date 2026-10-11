import { describe, it, expect } from 'vitest'
import {
  generateSanskritVerb,
  analyzeSanskritVerb,
  SANSKRIT_VERB_SEED,
  SANSKRIT_NUMBER_LABELS,
  SANSKRIT_VOICE_LABELS,
  type SanskritVerbForm,
} from '../morphology-sanskrit'

describe('古典语引 梵语动词引擎（波次② √as/√bhū/√kṛ/√vid 填充）', () => {
  it('SEED 含 4 个最高频根', () => {
    expect(SANSKRIT_VERB_SEED).toHaveLength(4)
    expect(SANSKRIT_VERB_SEED.map((p) => p.root)).toEqual(['as', 'bhū', 'kṛ', 'vid'])
  })

  it('generateSanskritVerb 产出全部显式形态（46 形）', () => {
    const all: SanskritVerbForm[] = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p))
    expect(all).toHaveLength(46)
    // 代表性：√as 现在直陈 3sg
    const as3 = all.find(
      (f) =>
        f.root === 'as' && f.mood === 'ind' && f.tense === 'pres' && f.purusha === '3' && f.number === 'sg',
    )
    expect(as3?.form).toBe('asti')
    expect(as3?.features).toBe('直陈式·他善（主动）·现在时·第三人称·单数')
    // √bhū 3sg
    const bh3 = all.find((f) => f.root === 'bhū' && f.purusha === '3' && f.number === 'sg' && f.mood === 'ind')
    expect(bh3?.form).toBe('bhavati')
    // √kṛ 3sg
    const kr3 = all.find((f) => f.root === 'kṛ' && f.purusha === '3' && f.number === 'sg' && f.mood === 'ind')
    expect(kr3?.form).toBe('karoti')
    // √vid 3sg
    const vid3 = all.find((f) => f.root === 'vid' && f.purusha === '3' && f.number === 'sg' && f.mood === 'ind')
    expect(vid3?.form).toBe('vetti')
  })

  it('analyzeSanskritVerb 反向还原（定位 root + 语法属性，不串味）', () => {
    expect(analyzeSanskritVerb('asti')?.root).toBe('as')
    expect(analyzeSanskritVerb('bhavati')?.root).toBe('bhū')
    expect(analyzeSanskritVerb('karoti')?.root).toBe('kṛ')
    expect(analyzeSanskritVerb('vetti')?.root).toBe('vid')
    expect(analyzeSanskritVerb('')).toBeNull()
  })

  it('analyzeSanskritVerb 大小写不敏感（IAST 罗马化小写存储）', () => {
    expect(analyzeSanskritVerb('ASTI')?.root).toBe('as')
    expect(analyzeSanskritVerb('Bhavati')?.root).toBe('bhū')
  })

  it('梵语原生维度标签齐全（双数 dual / 他善·自善·被动）', () => {
    expect(SANSKRIT_NUMBER_LABELS.du).toBe('双数')
    expect(SANSKRIT_VOICE_LABELS.para).toBe('他善（主动）')
    expect(SANSKRIT_VOICE_LABELS.atm).toBe('自善（中动）')
  })
})
