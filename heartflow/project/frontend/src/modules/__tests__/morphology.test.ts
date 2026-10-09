import { describe, it, expect } from 'vitest'
import {
  generateLatinNoun,
  analyzeLatinNoun,
  LATIN_NOUN_SEED_LEXICON,
  type LatinNounEntry,
} from '../morphology'

function toMap(entry: LatinNounEntry): Record<string, string> {
  const forms = generateLatinNoun(entry)
  expect(forms).toHaveLength(12)
  const m: Record<string, string> = {}
  for (const f of forms) m[`${f.case}_${f.number}`] = f.form
  return m
}

describe('拉丁名词 5 变格形态生成', () => {
  it('第一变格 mensa（阴）生成 12 形', () => {
    const by = toMap({ lemma: 'mensa', declension: 1, gender: 'f' })
    expect(by.nom_sg).toBe('mensa')
    expect(by.gen_sg).toBe('mensae')
    expect(by.abl_sg).toBe('mensa')
    expect(by.nom_pl).toBe('mensae')
    expect(by.gen_pl).toBe('mensarum')
    expect(by.acc_pl).toBe('mensas')
  })

  it('第一变格 puella（阴）词干推导正确', () => {
    const by = toMap({ lemma: 'puella', declension: 1, gender: 'f' })
    expect(by.gen_sg).toBe('puellae')
    expect(by.dat_pl).toBe('puellis')
  })

  it('第二变格 dominus（阳）呼格/宾格/属复', () => {
    const by = toMap({ lemma: 'dominus', declension: 2, gender: 'm' })
    expect(by.nom_sg).toBe('dominus')
    expect(by.voc_sg).toBe('domine')
    expect(by.acc_sg).toBe('dominum')
    expect(by.gen_pl).toBe('dominorum')
  })

  it('第二变格 regnum（中）主复/宾复为 -a', () => {
    const by = toMap({ lemma: 'regnum', declension: 2, gender: 'n' })
    expect(by.nom_sg).toBe('regnum')
    expect(by.nom_pl).toBe('regna')
    expect(by.acc_pl).toBe('regna')
    expect(by.abl_sg).toBe('regno')
  })

  it('第三变格 rex（阳，词干 reg）', () => {
    const by = toMap({ lemma: 'rex', declension: 3, gender: 'm', stem: 'reg' })
    expect(by.nom_sg).toBe('rex')
    expect(by.acc_sg).toBe('regem')
    expect(by.gen_sg).toBe('regis')
    expect(by.nom_pl).toBe('reges')
  })

  it('第三变格 corpus（中，词干 corpor）', () => {
    const by = toMap({ lemma: 'corpus', declension: 3, gender: 'n', stem: 'corpor' })
    expect(by.nom_sg).toBe('corpus')
    expect(by.abl_sg).toBe('corpore')
    expect(by.gen_sg).toBe('corporis')
    expect(by.nom_pl).toBe('corpora')
  })

  it('第三变格 civitas（阴，词干 civitat）', () => {
    const by = toMap({ lemma: 'civitas', declension: 3, gender: 'f', stem: 'civitat' })
    expect(by.acc_sg).toBe('civitatem')
    expect(by.gen_pl).toBe('civitatum')
  })

  it('第四变格 census（阳）与格单/属复', () => {
    const by = toMap({ lemma: 'census', declension: 4, gender: 'm' })
    expect(by.dat_sg).toBe('censui')
    expect(by.gen_pl).toBe('censuum')
  })

  it('第四变格 cornu（中）主单 -u / 主复 -ua', () => {
    const by = toMap({ lemma: 'cornu', declension: 4, gender: 'n' })
    expect(by.nom_sg).toBe('cornu')
    expect(by.nom_pl).toBe('cornua')
  })

  it('第五变格 res（阴）属单/夺单/与单', () => {
    const by = toMap({ lemma: 'res', declension: 5, gender: 'f' })
    expect(by.nom_sg).toBe('res')
    expect(by.gen_sg).toBe('rei')
    expect(by.dat_sg).toBe('rei')
    expect(by.abl_sg).toBe('re')
  })
})

describe('拉丁名词反向还原（analyzeLatinNoun）', () => {
  it('regem → rex / 宾格 / 单数', () => {
    const a = analyzeLatinNoun('regem')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('rex')
    expect(a!.case).toBe('acc')
    expect(a!.number).toBe('sg')
  })

  it('mensarum → mensa / 属格 / 复数', () => {
    const a = analyzeLatinNoun('mensarum')
    expect(a!.lemma).toBe('mensa')
    expect(a!.case).toBe('gen')
    expect(a!.number).toBe('pl')
  })

  it('dominorum → dominus / 属格 / 复数', () => {
    const a = analyzeLatinNoun('dominorum')
    expect(a!.lemma).toBe('dominus')
    expect(a!.case).toBe('gen')
    expect(a!.number).toBe('pl')
  })

  it('未收录词形返回 null', () => {
    expect(analyzeLatinNoun('zzzzzz')).toBeNull()
  })

  it('空格与大小写不敏感', () => {
    expect(analyzeLatinNoun('  REGEM ')!.lemma).toBe('rex')
  })

  it('种子词库覆盖 12 词条且各生成 12 形', () => {
    expect(LATIN_NOUN_SEED_LEXICON).toHaveLength(12)
    for (const e of LATIN_NOUN_SEED_LEXICON) {
      expect(generateLatinNoun(e)).toHaveLength(12)
    }
  })
})
