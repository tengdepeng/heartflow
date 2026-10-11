import { describe, it, expect } from 'vitest'
import {
  generateIrregularVerb,
  analyzeIrregularVerb,
  LATIN_IRREGULAR_VERB_SEED,
  SUM_AUX_FORMS,
  type LatinIrregularParadigm,
} from '../morphology-irregular'

function indMap(p: LatinIrregularParadigm): Record<string, string> {
  const forms = generateIrregularVerb(p)
  const m: Record<string, string> = {}
  for (const f of forms) if (f.mood === 'ind') m[f.person!] = f.form
  return m
}

describe('拉丁不规则动词 现在时主动态直陈式 形态生成', () => {
  it('sum（是）生成 6 形', () => {
    const p = LATIN_IRREGULAR_VERB_SEED[0]
    const by = indMap(p)
    expect(by['1sg']).toBe('sum')
    expect(by['2sg']).toBe('es')
    expect(by['3sg']).toBe('est')
    expect(by['1pl']).toBe('sumus')
    expect(by['2pl']).toBe('estis')
    expect(by['3pl']).toBe('sunt')
  })

  it('possum（能）生成 6 形', () => {
    const by = indMap(LATIN_IRREGULAR_VERB_SEED[1])
    expect(by['1sg']).toBe('possum')
    expect(by['3sg']).toBe('potest')
    expect(by['3pl']).toBe('possunt')
  })

  it('eō（去）生成 6 形（注意 eunt 非 it）', () => {
    const by = indMap(LATIN_IRREGULAR_VERB_SEED[2])
    expect(by['1sg']).toBe('eō')
    expect(by['2sg']).toBe('īs')
    expect(by['3sg']).toBe('it')
    expect(by['3pl']).toBe('eunt')
  })

  it('ferō（带）与 volō（愿）/ nōlō（不愿）/ mālō（更愿）生成 6 形', () => {
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[3])['3sg']).toBe('fert')
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[4])['2sg']).toBe('vīs')
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[5])['1sg']).toBe('nōlō')
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[6])['3sg']).toBe('māvult')
  })

  it('nōlō 否定形含 nōn 前缀', () => {
    const by = indMap(LATIN_IRREGULAR_VERB_SEED[5])
    expect(by['2sg']).toBe('nōn vīs')
    expect(by['3sg']).toBe('nōn vult')
  })
})

describe('拉丁不规则动词 命令式 + 不定式', () => {
  it('sum 命令式 2sg/2pl = es/este，不定式 esse', () => {
    const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[0])
    const imp = forms.filter((f) => f.mood === 'imp')
    expect(imp.find((f) => f.person === '2sg')!.form).toBe('es')
    expect(imp.find((f) => f.person === '2pl')!.form).toBe('este')
    expect(forms.find((f) => f.mood === 'inf')!.form).toBe('esse')
  })

  it('volō 无命令式（仅直陈 + 不定式；直陈六时态共 36 形）', () => {
    const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[4])
    expect(forms.filter((f) => f.mood === 'imp')).toHaveLength(0)
    expect(forms.filter((f) => f.mood === 'ind')).toHaveLength(36) // 现/未完/将来/完成/过去完成/将来完成 各 6
  })
})

describe('拉丁不规则动词反向还原（analyzeIrregularVerb）', () => {
  it('sunt → sum / 直陈式 / 第三人称复数', () => {
    const a = analyzeIrregularVerb('sunt')
    expect(a).not.toBeNull()
    expect(a!.citation).toBe('sum')
    expect(a!.lemma).toBe('esse')
    expect(a!.mood).toBe('ind')
    expect(a!.person).toBe('3pl')
  })

  it('potest → possum / 直陈式 / 第三人称单数', () => {
    const a = analyzeIrregularVerb('potest')
    expect(a!.citation).toBe('possum')
    expect(a!.person).toBe('3sg')
  })

  it('nōn vīs（带空格与大小写） → nōlō / 2sg', () => {
    expect(analyzeIrregularVerb('  NŌN VĪS ')!.citation).toBe('nōlō')
    expect(analyzeIrregularVerb('nōn vīs')!.person).toBe('2sg')
  })

  it('未收录返回 null', () => {
    expect(analyzeIrregularVerb('zzz')).toBeNull()
  })

  it('种子范式覆盖 7 词条且各生成形态', () => {
    expect(LATIN_IRREGULAR_VERB_SEED).toHaveLength(7)
    for (const p of LATIN_IRREGULAR_VERB_SEED) {
      const f = generateIrregularVerb(p)
      expect(f.length).toBeGreaterThanOrEqual(7) // 6 直陈 + 至少不定式
    }
  })
})


describe('拉丁不规则动词 未完成时/将来时 直陈式（切片3b，先覆盖 sum）', () => {
  it('SUM_AUX_FORMS 未完/将来 6 人称（与切片7b 被动态完成时同源，单一真源校验）', () => {
    expect(SUM_AUX_FORMS.imp).toEqual(['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'])
    expect(SUM_AUX_FORMS.fut).toEqual(['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'])
  })

  it('sum 经 generateIrregularVerb 产出未完/将来直陈式（含 eram/erit，特征区分时态）', () => {
    const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[0])
    const list = forms.map((f) => f.form)
    for (const w of [
      'eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant',
      'erō', 'eris', 'erit', 'erimus', 'eritis', 'erint',
    ]) {
      expect(list).toContain(w)
    }
    const imperf = forms.find((f) => f.form === 'eram')!
    expect(imperf.features).toContain('未完成时')
    const fut = forms.find((f) => f.form === 'erō')!
    expect(fut.features).toContain('将来时')
  })

  it('反向还原 eram / erit / erant → sum / 直陈式 / 对应人称', () => {
    expect(analyzeIrregularVerb('eram')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('eram')!.person).toBe('1sg')
    expect(analyzeIrregularVerb('erit')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('erant')!.person).toBe('3pl')
  })

  it('possum（切片3c/3d）现已产出未完/将来/完成时直陈式，直陈六时态共 36 形', () => {
    const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[1])
    expect(forms.filter((f) => f.mood === 'ind')).toHaveLength(36)
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[1])['1sg']).toBe('possum') // presInd 仍最后写入，1sg 不破
    for (const w of [
      'poteram', 'poterās', 'poterat', 'poterāmus', 'poterātis', 'poterant',
      'poterō', 'poteris', 'poterit', 'poterimus', 'poteritis', 'poterunt',
      'potuī', 'potuistī', 'potuit', 'potuimus', 'potuistis', 'potuērunt',
    ]) {
      expect(forms.map((f) => f.form)).toContain(w)
    }
    expect(forms.find((f) => f.form === 'poteram')!.features).toContain('未完成时')
    expect(forms.find((f) => f.form === 'poterō')!.features).toContain('将来时')
    expect(forms.find((f) => f.form === 'potuī')!.features).toContain('完成时')
  })
})

describe('拉丁不规则动词 未完成时/将来时 直陈式（切片3c，其余 6 动词）', () => {
  const others = LATIN_IRREGULAR_VERB_SEED.slice(1) // possum..mālō

  it('6 动词直陈六时态共 36 形（现/未完/将来/完成/过去完成/将来完成 各 6）', () => {
    for (const p of others) {
      expect(generateIrregularVerb(p).filter((f) => f.mood === 'ind')).toHaveLength(36)
      expect(p.impInd).toBeDefined()
      expect(p.futInd).toBeDefined()
      expect(p.perfStem).toBeDefined()
    }
  })

  it('各动词未完/将来 代表形生成正确（poteram/ībam/ferēbat/volēbat/nōlēbat/mālēbat）', () => {
    const checks: Array<[number, string, string]> = [
      [1, 'poteram', 'possum'],
      [2, 'ībam', 'eō'],
      [3, 'ferēbat', 'ferō'],
      [4, 'volēbat', 'volō'],
      [5, 'nōlēbat', 'nōlō'],
      [6, 'mālēbat', 'mālō'],
    ]
    for (const [idx, form, cit] of checks) {
      const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[idx])
      const f = forms.find((x) => x.form === form)!
      expect(f.citation).toBe(cit)
      expect(f.features).toContain('未完成时')
    }
  })

  it('反向还原未完/将来代表形 → 正确动词/人称，且不串味', () => {
    expect(analyzeIrregularVerb('poterat')!.citation).toBe('possum')
    expect(analyzeIrregularVerb('poterat')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('ībit')!.citation).toBe('eō') // 将来 3sg
    expect(analyzeIrregularVerb('ībit')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('feret')!.citation).toBe('ferō')
    expect(analyzeIrregularVerb('volet')!.citation).toBe('volō')
    expect(analyzeIrregularVerb('nōlet')!.citation).toBe('nōlō')
    expect(analyzeIrregularVerb('mālet')!.citation).toBe('mālō')
    expect(analyzeIrregularVerb('eram')!.citation).toBe('sum') // 不与 sum 串味
  })

  it('未完/将来 代表形经生成标记正确时态（poterō=将来 / ībit=将来）', () => {
    const posse = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[1])
    expect(posse.find((f) => f.form === 'poterō')!.features).toContain('将来时')
    const eo = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[2])
    expect(eo.find((f) => f.form === 'ībit')!.features).toContain('将来时')
  })

  it('nōlō 未完/将来 不带 nōn 前缀（否定已内置于动词形态）', () => {
    const forms = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[5])
    for (const f of forms) {
      if (f.features.includes('未完成时') || f.features.includes('将来时')) {
        expect(f.form).not.toContain('nōn')
      }
    }
  })

  it('种子范式总形态数随六时态扩展（7 词条均 ≥37 形）', () => {
    for (const p of LATIN_IRREGULAR_VERB_SEED) {
      const f = generateIrregularVerb(p)
      expect(f.length).toBeGreaterThanOrEqual(37) // 现/未完/将来/完成/过去完成/将来完成 36 + 至少不定式
    }
  })
})

describe('拉丁不规则动词 完成时系统 主动直陈式（切片3d，7 动词）', () => {
  const all = LATIN_IRREGULAR_VERB_SEED

  it('7 动词均产出完成时/过去完成时/将来完成时（直陈共 36 形）', () => {
    for (const p of all) {
      expect(generateIrregularVerb(p).filter((f) => f.mood === 'ind')).toHaveLength(36) // 六时态 × 6
      expect(p.perfStem).toBeDefined()
    }
    const sum = generateIrregularVerb(all[0])
    for (const w of ['fuī', 'fuistī', 'fuit', 'fuimus', 'fuistis', 'fuērunt']) {
      expect(sum.map((f) => f.form)).toContain(w)
    }
  })

  it('各动词完成时代表形生成正确（fuī/potuī/iit/tulit/voluit/nōluit/māluit）', () => {
    const checks: Array<[number, string, string]> = [
      [0, 'fuī', 'sum'],
      [1, 'potuī', 'possum'],
      [2, 'iit', 'eō'],
      [3, 'tulit', 'ferō'],
      [4, 'voluit', 'volō'],
      [5, 'nōluit', 'nōlō'],
      [6, 'māluit', 'mālō'],
    ]
    for (const [idx, form, cit] of checks) {
      const f = generateIrregularVerb(all[idx]).find((x) => x.form === form)!
      expect(f.citation).toBe(cit)
      expect(f.features).toContain('完成时')
    }
  })

  it('过去完成时/将来完成时 代表形生成正确（fueram/fuerō）', () => {
    const sum = generateIrregularVerb(all[0])
    expect(sum.find((f) => f.form === 'fueram')!.features).toContain('过去完成时')
    expect(sum.find((f) => f.form === 'fuerō')!.features).toContain('将来完成时')
  })

  it('反向还原完成时代表形 → 正确动词/人称，且不串味', () => {
    expect(analyzeIrregularVerb('fuī')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('fuī')!.person).toBe('1sg')
    expect(analyzeIrregularVerb('fuit')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('iit')!.citation).toBe('eō') // 与 eō present 3sg 'it' 区分
    expect(analyzeIrregularVerb('tulit')!.citation).toBe('ferō')
    expect(analyzeIrregularVerb('potuit')!.citation).toBe('possum')
    expect(analyzeIrregularVerb('voluit')!.citation).toBe('volō')
    expect(analyzeIrregularVerb('fueram')!.citation).toBe('sum')
  })

  it('eō present 3sg "it" 与 perfect 3sg "iit" 不串味（各自反向正确）', () => {
    expect(analyzeIrregularVerb('it')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('iit')!.person).toBe('3sg')
    expect(analyzeIrregularVerb('it')!.citation).toBe('eō')
    expect(analyzeIrregularVerb('iit')!.citation).toBe('eō')
  })
})
