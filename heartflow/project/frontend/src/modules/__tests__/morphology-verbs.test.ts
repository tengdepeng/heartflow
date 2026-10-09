import { describe, it, expect } from 'vitest'
import {
  generateLatinVerb,
  analyzeLatinVerb,
  LATIN_VERB_SEED_LEXICON,
  type LatinVerbEntry,
} from '../morphology-verbs'

function toMap(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerb(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}

describe('拉丁动词 现在时主动态直陈式 形态生成', () => {
  it('第一变位法 amāre 生成 6 形', () => {
    const by = toMap({ lemma: 'amāre', conjugation: 1 })
    expect(by['1sg']).toBe('amō')
    expect(by['2sg']).toBe('amās')
    expect(by['3sg']).toBe('amat')
    expect(by['1pl']).toBe('amāmus')
    expect(by['2pl']).toBe('amātis')
    expect(by['3pl']).toBe('amant')
  })

  it('第二变位法 monēre 生成 6 形', () => {
    const by = toMap({ lemma: 'monēre', conjugation: 2 })
    expect(by['1sg']).toBe('moneō')
    expect(by['2sg']).toBe('monēs')
    expect(by['3sg']).toBe('monet')
    expect(by['1pl']).toBe('monēmus')
    expect(by['2pl']).toBe('monētis')
    expect(by['3pl']).toBe('monent')
  })

  it('第三变位法 regere 生成 6 形（主题元音 i）', () => {
    const by = toMap({ lemma: 'regere', conjugation: 3 })
    expect(by['1sg']).toBe('regō')
    expect(by['2sg']).toBe('regis')
    expect(by['3sg']).toBe('regit')
    expect(by['1pl']).toBe('regimus')
    expect(by['2pl']).toBe('regitis')
    expect(by['3pl']).toBe('regunt')
  })

  it('第三变位法 -iō 变体 capere 生成 6 形', () => {
    const by = toMap({ lemma: 'capere', conjugation: 3, io: true })
    expect(by['1sg']).toBe('capiō')
    expect(by['2sg']).toBe('capis')
    expect(by['3sg']).toBe('capit')
    expect(by['1pl']).toBe('capimus')
    expect(by['2pl']).toBe('capitis')
    expect(by['3pl']).toBe('capiunt')
  })

  it('第四变位法 audīre 生成 6 形', () => {
    const by = toMap({ lemma: 'audīre', conjugation: 4 })
    expect(by['1sg']).toBe('audiō')
    expect(by['2sg']).toBe('audīs')
    expect(by['3sg']).toBe('audit')
    expect(by['1pl']).toBe('audīmus')
    expect(by['2pl']).toBe('audītis')
    expect(by['3pl']).toBe('audiunt')
  })
})

describe('拉丁动词反向还原（analyzeLatinVerb）', () => {
  it('amant → amāre / 第三人称复数', () => {
    const a = analyzeLatinVerb('amant')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
  })

  it('regis → regere / 第二人称单数', () => {
    const a = analyzeLatinVerb('regis')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('2sg')
  })

  it('capiunt → capere / 第三人称复数（-iō 变体）', () => {
    const a = analyzeLatinVerb('capiunt')
    expect(a!.lemma).toBe('capere')
    expect(a!.io).toBe(true)
    expect(a!.person).toBe('3pl')
  })

  it('未收录词形返回 null', () => {
    expect(analyzeLatinVerb('zzzzzz')).toBeNull()
  })

  it('空格与大小写不敏感', () => {
    expect(analyzeLatinVerb('  AMANT ')!.lemma).toBe('amāre')
  })

  it('种子词库覆盖 5 词条且各生成 6 形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerb(e)).toHaveLength(6)
    }
  })
})
