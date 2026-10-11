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
      expect(generateIrregularVerb(p).filter((f) => f.mood === 'ind' && f.voice !== 'pass')).toHaveLength(36) // 主动直陈六时态（被动态不计入）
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
      expect(generateIrregularVerb(p).filter((f) => f.mood === 'ind' && f.voice !== 'pass')).toHaveLength(36) // 主动直陈六时态 × 6（被动态不计入）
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

describe('拉丁不规则动词 被动态·完成时系统（切片3e，复用切片7b + SUM_AUX_FORMS）', () => {
  it('仅 eō/ferō 产出被动态形态（其余 5 动词无被动分词，静默跳过）', () => {
    const expected: Array<[number, boolean]> = [
      [0, false], [1, false], [2, true], [3, true], [4, false], [5, false], [6, false],
    ]
    for (const [idx, hasPass] of expected) {
      const pass = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[idx]).filter((f) => f.voice === 'pass')
      expect(pass.length).toBe(hasPass ? 6 + 54 + 36 : 0) // 分词单词 6 + 分词+sum 直陈三时态各 18 + 分词+sum 虚拟式两时态各 18（切片3i）
      if (hasPass) {
        expect(pass.filter((f) => f.mood === 'ptc')).toHaveLength(6)
        expect(pass.filter((f) => f.mood === 'ind')).toHaveLength(54)
      }
    }
  })

  it('eō 被动分词单词正确（ītus/ītī/īta/ītae/ītum/īta，性×数）', () => {
    const eo = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[2])
    const ptc = eo.filter((f) => f.mood === 'ptc' && f.voice === 'pass').map((f) => f.form)
    expect(ptc).toEqual(['ītus', 'īta', 'ītum', 'ītī', 'ītae', 'īta'])
  })

  it('ferō 被动分词单词正确（lātus/lātī/lāta/lātae/lātum/lāta）', () => {
    const fe = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[3])
    const ptc = fe.filter((f) => f.mood === 'ptc' && f.voice === 'pass').map((f) => f.form)
    expect(ptc).toEqual(['lātus', 'lāta', 'lātum', 'lātī', 'lātae', 'lāta'])
  })

  it('分词+sum 分析形式：eō 完成时 18 形且特征含「被动态·完成时」', () => {
    const eo = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[2])
    const perf = eo.filter((f) => f.voice === 'pass' && f.tense === 'perf' && f.mood === 'ind')
    expect(perf).toHaveLength(18)
    const one = eo.find((f) => f.form === 'ītus sum' && f.voice === 'pass')!
    expect(one.features).toContain('完成时')
    expect(one.features).toContain('被动态')
    expect(one.gender).toBe('m')
    expect(one.person).toBe('1sg')
  })

  it('分词+sum 分析形式：ferō 将来完成时 3pl 中性 = lāta erint（性·数·人称吻合）', () => {
    const fe = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[3])
    const futperf3plN = fe.find((f) => f.form === 'lāta erint' && f.voice === 'pass')!
    expect(futperf3plN.tense).toBe('futperf')
    expect(futperf3plN.gender).toBe('n')
    expect(futperf3plN.number).toBe('pl')
    expect(futperf3plN.person).toBe('3pl')
    const plup3sgF = fe.find((f) => f.form === 'lāta erat' && f.voice === 'pass')!
    expect(plup3sgF.tense).toBe('plup')
    expect(plup3sgF.gender).toBe('f')
  })

  it('反向还原 分词单词 → 正确动词/性别/数（ītus→eō m/sg；lāta→ferō f/sg 而非 n/pl）', () => {
    const a = analyzeIrregularVerb('ītus')!
    expect(a.citation).toBe('eō'); expect(a.gender).toBe('m'); expect(a.number).toBe('sg'); expect(a.mood).toBe('ptc')
    const b = analyzeIrregularVerb('lāta')! // 同形 f/sg 与 n/pl → 取先入阴性单数
    expect(b.citation).toBe('ferō'); expect(b.gender).toBe('f'); expect(b.number).toBe('sg')
  })

  it('反向还原 分析形式短语（ītus sum → eō 被动态完成时 1sg；lātae sunt → ferō f/pl 3pl）', () => {
    const a = analyzeIrregularVerb('ītus sum')!
    expect(a.citation).toBe('eō'); expect(a.voice).toBe('pass'); expect(a.tense).toBe('perf'); expect(a.person).toBe('1sg')
    const b = analyzeIrregularVerb('lātae sunt')!
    expect(b.citation).toBe('ferō'); expect(b.gender).toBe('f'); expect(b.number).toBe('pl'); expect(b.person).toBe('3pl')
  })

  it('eō 主动直陈仍 36 形（被动态不计入主动直陈，且 presInd 最后写入使 indMap 不破）', () => {
    const eo = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[2]).filter((f) => f.mood === 'ind' && f.voice !== 'pass')
    expect(eo).toHaveLength(36)
    expect(indMap(LATIN_IRREGULAR_VERB_SEED[2])['3sg']).toBe('it') // 不受影响
  })
})

describe('拉丁不规则动词 被动态·完成时系统·虚拟式（切片3i，分词 + sum 虚拟式助动词）', () => {
  it('仅 eō/ferō 产出被动态虚拟式（各 36 形 = 2 时态 × 6 人称 × 3 性别；sum/possum/volō/nōlō/mālō 无被动分词 → 0）', () => {
    const expected: Array<[number, boolean]> = [
      [0, false], [1, false], [2, true], [3, true], [4, false], [5, false], [6, false],
    ]
    for (const [idx, hasPass] of expected) {
      const subPass = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[idx]).filter((f) => f.mood === 'sub' && f.voice === 'pass')
      expect(subPass.length).toBe(hasPass ? 36 : 0) // 完成时(perf)+过去完成时(plup) 各 18
      if (hasPass) {
        expect(subPass.filter((f) => f.tense === 'perf')).toHaveLength(18)
        expect(subPass.filter((f) => f.tense === 'plup')).toHaveLength(18)
      }
    }
  })

  it('eō 被动虚拟式代表形（ītus sim→perf 1sg m；ītus essem→plup 1sg m）', () => {
    const eo = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[2])
    const perf1sgM = eo.find((f) => f.form === 'ītus sim' && f.voice === 'pass')!
    expect(perf1sgM.mood).toBe('sub'); expect(perf1sgM.tense).toBe('perf')
    expect(perf1sgM.gender).toBe('m'); expect(perf1sgM.person).toBe('1sg')
    const plup1sgM = eo.find((f) => f.form === 'ītus essem' && f.voice === 'pass')!
    expect(plup1sgM.mood).toBe('sub'); expect(plup1sgM.tense).toBe('plup')
    expect(plup1sgM.gender).toBe('m'); expect(plup1sgM.person).toBe('1sg')
  })

  it('ferō 被动虚拟式代表形（lāta sim→perf 1sg f；lāta essem→plup 1sg f）', () => {
    const fe = generateIrregularVerb(LATIN_IRREGULAR_VERB_SEED[3])
    const perf1sgF = fe.find((f) => f.form === 'lāta sim' && f.voice === 'pass')!
    expect(perf1sgF.mood).toBe('sub'); expect(perf1sgF.tense).toBe('perf')
    expect(perf1sgF.gender).toBe('f'); expect(perf1sgF.person).toBe('1sg')
    const plup1sgF = fe.find((f) => f.form === 'lāta essem' && f.voice === 'pass')!
    expect(plup1sgF.mood).toBe('sub'); expect(plup1sgF.tense).toBe('plup')
    expect(plup1sgF.gender).toBe('f'); expect(plup1sgF.person).toBe('1sg')
  })

  it('反向还原 分词+虚拟式助动词（ītus sim→eō mood=sub voice=pass tense=perf；lāta essem→ferō mood=sub voice=pass tense=plup）', () => {
    const a = analyzeIrregularVerb('ītus sim')!
    expect(a.citation).toBe('eō'); expect(a.mood).toBe('sub'); expect(a.voice).toBe('pass')
    expect(a.tense).toBe('perf'); expect(a.gender).toBe('m'); expect(a.person).toBe('1sg')
    const b = analyzeIrregularVerb('lāta essem')!
    expect(b.citation).toBe('ferō'); expect(b.mood).toBe('sub'); expect(b.voice).toBe('pass')
    expect(b.tense).toBe('plup'); expect(b.gender).toBe('f'); expect(b.person).toBe('1sg')
  })

  it('被动态虚拟式不与 分词+sum 直陈串味（ītus sim mood=sub ≠ ītus sum mood=ind；lāta essem mood=sub ≠ lāta erat mood=ind）', () => {
    expect(analyzeIrregularVerb('ītus sim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('ītus sum')!.mood).toBe('ind') // 直陈完成时（eō）
    expect(analyzeIrregularVerb('lāta essem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('lāta erat')!.mood).toBe('ind') // 直陈过去完成时（ferō）
  })
})

describe('拉丁不规则动词 现在虚拟式（切片3f，对称切片8 规则动词）', () => {
  const all = LATIN_IRREGULAR_VERB_SEED
  it('7 动词均产出现在虚拟式 6 形（mood=sub, tense=pres）', () => {
    for (const p of all) {
      const sub = generateIrregularVerb(p).filter((f) => f.mood === 'sub' && f.tense === 'pres')
      expect(sub).toHaveLength(6)
      expect(p.presSub).toBeDefined()
    }
  })

  it('各动词虚拟式代表形生成正确（sim/sint…possim/possint/eam/eant/feram/ferant/velim/velint/nōlim/nōlint/mālim/mālint）', () => {
    const checks: Array<[number, string, string]> = [
      [0, 'sim', 'sum'], [0, 'sint', 'sum'],
      [1, 'possim', 'possum'], [1, 'possint', 'possum'],
      [2, 'eam', 'eō'], [2, 'eant', 'eō'],
      [3, 'feram', 'ferō'], [3, 'ferant', 'ferō'],
      [4, 'velim', 'volō'], [4, 'velint', 'volō'],
      [5, 'nōlim', 'nōlō'], [5, 'nōlint', 'nōlō'],
      [6, 'mālim', 'mālō'], [6, 'mālint', 'mālō'],
    ]
    for (const [idx, form, cit] of checks) {
      const f = generateIrregularVerb(all[idx]).find((x) => x.form === form && x.mood === 'sub')!
      expect(f.citation).toBe(cit)
      expect(f.mood).toBe('sub')
      expect(f.tense).toBe('pres')
    }
  })

  it('反向还原虚拟式 → mood=sub, tense=pres（sim→sum 1sg；eam→eō 1sg；velim→volō 1sg）', () => {
    expect(analyzeIrregularVerb('sim')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('sim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('sim')!.tense).toBe('pres')
    expect(analyzeIrregularVerb('sim')!.person).toBe('1sg')
    expect(analyzeIrregularVerb('eam')!.citation).toBe('eō')
    expect(analyzeIrregularVerb('eam')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('velim')!.citation).toBe('volō')
    expect(analyzeIrregularVerb('nōlim')!.citation).toBe('nōlō')
    expect(analyzeIrregularVerb('mālim')!.citation).toBe('mālō')
  })

  it('feram 同形边界：将来时 1sg 直陈优先入索引（直陈优先于虚拟式）', () => {
    const fe = generateIrregularVerb(all[3])
    const feramForms = fe.filter((f) => f.form === 'feram')
    expect(feramForms).toHaveLength(2) // 将来直陈(ind, tense 未设) + 现在虚拟(sub, tense=pres)
    expect(feramForms.some((f) => f.mood === 'ind')).toBe(true)
    expect(feramForms.some((f) => f.mood === 'sub' && f.tense === 'pres')).toBe(true)
    const a = analyzeIrregularVerb('feram')!
    expect(a.citation).toBe('ferō')
    expect(a.mood).toBe('ind') // 直陈优先（将来直陈先于虚拟式入索引；直陈时态 tense 字段未设，靠 features 区分）
  })

  it('ferat/ferās 等虚拟式不与将来时 ferēs/feret 串味', () => {
    expect(analyzeIrregularVerb('ferat')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('ferat')!.tense).toBe('pres')
    expect(analyzeIrregularVerb('feret')!.mood).toBe('ind') // 将来（直陈）
    expect(analyzeIrregularVerb('ferēs')!.mood).toBe('ind') // 将来 2sg（直陈，tense 字段未设）
  })

  it('indMap 仍只取直陈式，presInd 最后写入使 indMap(sum) 不破', () => {
    expect(indMap(all[0])['1sg']).toBe('sum')
    // 虚拟式不计入 ind（主动直陈六时态仍为 36，剔除被动态分析形式）
    expect(generateIrregularVerb(all[0]).filter((f) => f.mood === 'ind' && f.voice !== 'pass')).toHaveLength(36)
  })
})

describe('拉丁不规则动词 未完成虚拟式（切片3g，对称切片8b 规则动词）', () => {
  const all = LATIN_IRREGULAR_VERB_SEED
  it('7 动词均产出未完成虚拟式 6 形（mood=sub, tense=imp）', () => {
    for (const p of all) {
      const sub = generateIrregularVerb(p).filter((f) => f.mood === 'sub' && f.tense === 'imp')
      expect(sub).toHaveLength(6)
      expect(p.impSub).toBeDefined()
    }
  })

  it('各动词未完成虚拟式代表形生成正确（essem/essent…possem/possent/īrem/īrent/ferrem/ferrent/vellem/velint/nōllem/nōllent/māllem/māllent）', () => {
    const checks: Array<[number, string, string]> = [
      [0, 'essem', 'sum'], [0, 'essent', 'sum'],
      [1, 'possem', 'possum'], [1, 'possent', 'possum'],
      [2, 'īrem', 'eō'], [2, 'īrent', 'eō'],
      [3, 'ferrem', 'ferō'], [3, 'ferrent', 'ferō'],
      [4, 'vellem', 'volō'], [4, 'vellent', 'volō'],
      [5, 'nōllem', 'nōlō'], [5, 'nōllent', 'nōlō'],
      [6, 'māllem', 'mālō'], [6, 'māllent', 'mālō'],
    ]
    for (const [idx, form, cit] of checks) {
      const f = generateIrregularVerb(all[idx]).find((x) => x.form === form && x.mood === 'sub')!
      expect(f.citation).toBe(cit)
      expect(f.mood).toBe('sub')
      expect(f.tense).toBe('imp')
    }
  })

  it('反向还原未完成虚拟式 → mood=sub, tense=imp（essem→sum 1sg；īrem→eō 1sg；vellem→volō 1sg）', () => {
    expect(analyzeIrregularVerb('essem')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('essem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('essem')!.tense).toBe('imp')
    expect(analyzeIrregularVerb('essem')!.person).toBe('1sg')
    expect(analyzeIrregularVerb('īrem')!.citation).toBe('eō')
    expect(analyzeIrregularVerb('īrem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('vellem')!.citation).toBe('volō')
    expect(analyzeIrregularVerb('nōllem')!.citation).toBe('nōlō')
    expect(analyzeIrregularVerb('māllem')!.citation).toBe('mālō')
  })

  it('未完成虚拟式不与同动词其他时态串味（essem≠eram 直陈未完；īrem≠ībam 直陈未完；ferrem≠ferēbam 直陈未完）', () => {
    expect(analyzeIrregularVerb('essem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('eram')!.mood).toBe('ind') // 直陈未完成（sum）
    expect(analyzeIrregularVerb('īrem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('ībam')!.mood).toBe('ind') // 直陈未完成（eō）
    expect(analyzeIrregularVerb('ferrem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('ferēbam')!.mood).toBe('ind') // 直陈未完成（ferō）
  })

  it('indMap 仍只取直陈式，presInd 最后写入使 indMap(sum) 不破（主动直陈六时态仍 36）', () => {
    expect(indMap(all[0])['1sg']).toBe('sum')
    expect(generateIrregularVerb(all[0]).filter((f) => f.mood === 'ind' && f.voice !== 'pass')).toHaveLength(36)
  })
})

describe('拉丁不规则动词 完成时虚拟式 / 过去完成时虚拟式（切片3h，对称切片5 完成时系统）', () => {
  const all = LATIN_IRREGULAR_VERB_SEED
  it('7 动词均产出完成时虚拟式 6 形（mood=sub, tense=perf）与过去完成时虚拟式 6 形（mood=sub, tense=plup）', () => {
    for (const p of all) {
      const perf = generateIrregularVerb(p).filter((f) => f.mood === 'sub' && f.tense === 'perf' && f.voice !== 'pass')
      const plup = generateIrregularVerb(p).filter((f) => f.mood === 'sub' && f.tense === 'plup' && f.voice !== 'pass')
      expect(perf).toHaveLength(6)
      expect(plup).toHaveLength(6)
      expect(p.perfStem).toBeDefined()
    }
  })

  it('各动词完成时虚拟式代表形生成正确（fuerim/fuerint…potuerim/potuissem/ierim/issem/tulerim/tulissem/voluerim/voluissem/nōluerim/nōluissem/māluerim/māluissem）', () => {
    const checks: Array<[number, string, string]> = [
      [0, 'fuerim', 'sum'], [0, 'fuerint', 'sum'],
      [1, 'potuerim', 'possum'], [1, 'potuissem', 'possum'],
      [2, 'ierim', 'eō'], [2, 'issem', 'eō'],
      [3, 'tulerim', 'ferō'], [3, 'tulissem', 'ferō'],
      [4, 'voluerim', 'volō'], [4, 'voluissem', 'volō'],
      [5, 'nōluerim', 'nōlō'], [5, 'nōluissem', 'nōlō'],
      [6, 'māluerim', 'mālō'], [6, 'māluissem', 'mālō'],
    ]
    for (const [idx, form, cit] of checks) {
      const f = generateIrregularVerb(all[idx]).find((x) => x.form === form && x.mood === 'sub')!
      expect(f.citation).toBe(cit)
      expect(f.mood).toBe('sub')
      // ierim/issem 为完成时虚拟式；其余带 erim 者为完成时、带 issem 者为过去完成时
      if (form.endsWith('issem')) expect(f.tense).toBe('plup')
      else expect(f.tense).toBe('perf')
    }
  })

  it('反向还原完成时虚拟式 → mood=sub, tense=perf（fuerim→sum 1sg；ierim→eō 1sg）', () => {
    expect(analyzeIrregularVerb('fuerim')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('fuerim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('fuerim')!.tense).toBe('perf')
    expect(analyzeIrregularVerb('fuerim')!.person).toBe('1sg')
    expect(analyzeIrregularVerb('ierim')!.citation).toBe('eō')
    expect(analyzeIrregularVerb('ierim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('ierim')!.tense).toBe('perf')
  })

  it('反向还原过去完成时虚拟式 → mood=sub, tense=plup（fuissem→sum；issem→eō）', () => {
    expect(analyzeIrregularVerb('fuissem')!.citation).toBe('sum')
    expect(analyzeIrregularVerb('fuissem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('fuissem')!.tense).toBe('plup')
    expect(analyzeIrregularVerb('issem')!.citation).toBe('eō')
    expect(analyzeIrregularVerb('issem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('issem')!.tense).toBe('plup')
  })

  it('完成时虚拟式不与同动词直陈完成时串味（fuerim≠fuī 直陈；ierim≠īrem 未完虚拟；tulerim≠tulit 直陈）', () => {
    expect(analyzeIrregularVerb('fuerim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('fuī')!.mood).toBe('ind') // 直陈完成时（sum）
    expect(analyzeIrregularVerb('ierim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('īrem')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('īrem')!.tense).toBe('imp') // 未完成虚拟（eō）
    expect(analyzeIrregularVerb('tulerim')!.mood).toBe('sub')
    expect(analyzeIrregularVerb('tulit')!.mood).toBe('ind') // 直陈完成时（ferō）
  })

  it('indMap 仍只取直陈式，presInd 最后写入使 indMap(sum) 不破（主动直陈六时态仍 36）', () => {
    expect(indMap(all[0])['1sg']).toBe('sum')
    expect(generateIrregularVerb(all[0]).filter((f) => f.mood === 'ind' && f.voice !== 'pass')).toHaveLength(36)
  })
})
