import { describe, it, expect } from 'vitest'
import {
  generateLatinVerb,
  generateLatinVerbImperfect,
  generateLatinVerbPerfect,
  generateLatinVerbPluperfect,
  generateLatinVerbFuturePerfect,
  generateLatinVerbFuture,
  generateLatinVerbPassivePresent,
  generateLatinVerbPassiveImperfect,
  generateLatinVerbPassiveFuture,
  generateLatinVerbSubjunctivePresent,
  generateLatinVerbSubjunctiveImperfect,
  generateLatinVerbImperativePresent,
  generateLatinVerbInfinitivePresent,
  generateLatinVerbPerfectPassiveParticiple,
  generateLatinVerbPassivePerfect,
  generateLatinVerbPassivePluperfect,
  generateLatinVerbPassiveFuturePerfect,
  analyzeLatinVerb,
  LATIN_VERB_SEED_LEXICON,
  type LatinVerbEntry,
  type LatinGender,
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

function toMapImp(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerbImperfect(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}

describe('拉丁动词 未完成时主动态直陈式 形态生成（切片4）', () => {
  it('第一变位法 amāre 未完成时 6 形', () => {
    const by = toMapImp({ lemma: 'amāre', conjugation: 1 })
    expect(by['1sg']).toBe('amābam')
    expect(by['2sg']).toBe('amābās')
    expect(by['3sg']).toBe('amābat')
    expect(by['1pl']).toBe('amābāmus')
    expect(by['2pl']).toBe('amābātis')
    expect(by['3pl']).toBe('amābant')
  })

  it('第二变位法 monēre 未完成时 6 形', () => {
    const by = toMapImp({ lemma: 'monēre', conjugation: 2 })
    expect(by['1sg']).toBe('monēbam')
    expect(by['3sg']).toBe('monēbat')
    expect(by['3pl']).toBe('monēbant')
  })

  it('第三变位法 regere 未完成时（主题元音 ē）6 形', () => {
    const by = toMapImp({ lemma: 'regere', conjugation: 3 })
    expect(by['1sg']).toBe('regēbam')
    expect(by['2sg']).toBe('regēbās')
    expect(by['3sg']).toBe('regēbat')
    expect(by['2pl']).toBe('regēbātis')
  })

  it('第三变位法 -iō 变体 capere 未完成时（iē）6 形', () => {
    const by = toMapImp({ lemma: 'capere', conjugation: 3, io: true })
    expect(by['1sg']).toBe('capiēbam')
    expect(by['3sg']).toBe('capiēbat')
    expect(by['3pl']).toBe('capiēbant')
  })

  it('第四变位法 audīre 未完成时（īē）6 形', () => {
    const by = toMapImp({ lemma: 'audīre', conjugation: 4 })
    expect(by['1sg']).toBe('audiēbam')
    expect(by['3sg']).toBe('audiēbat')
    expect(by['3pl']).toBe('audiēbant')
  })
})

describe('拉丁动词反向还原（analyzeLatinVerb）覆盖未完成时', () => {
  it('amābant → amāre / 第三人称复数 / 未完成时', () => {
    const a = analyzeLatinVerb('amābant')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('imp')
  })

  it('regēbat → regere / 第三人称单数 / 未完成时', () => {
    const a = analyzeLatinVerb('regēbat')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('3sg')
    expect(a!.tense).toBe('imp')
  })

  it('capiēbam → capere / 第一人称单数 / 未完成时（-iō 变体）', () => {
    const a = analyzeLatinVerb('capiēbam')
    expect(a!.lemma).toBe('capere')
    expect(a!.io).toBe(true)
    expect(a!.tense).toBe('imp')
  })

  it('现在时形态仍可被还原（回归，不破坏切片2）', () => {
    const a = analyzeLatinVerb('amant')
    expect(a!.tense).toBe('pres')
    expect(a!.person).toBe('3pl')
  })
})


function toMapPerf(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerbPerfect(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}
function toMapPlup(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerbPluperfect(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}
function toMapFutperf(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerbFuturePerfect(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}

describe('拉丁动词 完成时系统·主动态·直陈式 形态生成（切片5）', () => {
  it('第一变位法 amāre 完成时 6 形', () => {
    const by = toMapPerf({ lemma: 'amāre', conjugation: 1, perfectStem: 'amāv' })
    expect(by['1sg']).toBe('amāvī')
    expect(by['2sg']).toBe('amāvistī')
    expect(by['3sg']).toBe('amāvit')
    expect(by['1pl']).toBe('amāvimus')
    expect(by['2pl']).toBe('amāvistis')
    expect(by['3pl']).toBe('amāvērunt')
  })

  it('第三变位法 regere 完成时（rēx-）6 形', () => {
    const by = toMapPerf({ lemma: 'regere', conjugation: 3, perfectStem: 'rēx' })
    expect(by['1sg']).toBe('rēxī')
    expect(by['3sg']).toBe('rēxit')
    expect(by['3pl']).toBe('rēxērunt')
  })

  it('第四变位法 audīre 完成时（audīv-）6 形', () => {
    const by = toMapPerf({ lemma: 'audīre', conjugation: 4, perfectStem: 'audīv' })
    expect(by['1sg']).toBe('audīvī')
    expect(by['2sg']).toBe('audīvistī')
    expect(by['3pl']).toBe('audīvērunt')
  })

  it('amāre 过去完成时 6 形', () => {
    const by = toMapPlup({ lemma: 'amāre', conjugation: 1, perfectStem: 'amāv' })
    expect(by['1sg']).toBe('amāveram')
    expect(by['3sg']).toBe('amāverat')
    expect(by['3pl']).toBe('amāverant')
  })

  it('amāre 将来完成时 6 形', () => {
    const by = toMapFutperf({ lemma: 'amāre', conjugation: 1, perfectStem: 'amāv' })
    expect(by['1sg']).toBe('amāverō')
    expect(by['3sg']).toBe('amāverit')
    expect(by['3pl']).toBe('amāverint')
  })

  it('缺 perfectStem 的词条完成时系统返回空（纯函数不崩）', () => {
    const e: LatinVerbEntry = { lemma: 'amāre', conjugation: 1 }
    expect(generateLatinVerbPerfect(e)).toHaveLength(0)
    expect(generateLatinVerbPluperfect(e)).toHaveLength(0)
    expect(generateLatinVerbFuturePerfect(e)).toHaveLength(0)
  })
})

describe('拉丁动词反向还原 覆盖完成时系统（切片5）', () => {
  it('amāvērunt → amāre / 3pl / 完成时', () => {
    const a = analyzeLatinVerb('amāvērunt')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('perf')
  })

  it('amāverant → amāre / 3pl / 过去完成时', () => {
    const a = analyzeLatinVerb('amāverant')
    expect(a!.tense).toBe('plup')
  })

  it('amāverō → amāre / 1sg / 将来完成时', () => {
    const a = analyzeLatinVerb('amāverō')
    expect(a!.person).toBe('1sg')
    expect(a!.tense).toBe('futperf')
  })

  it('现在时/未完成时形态仍可被还原（回归，不破坏切片2/4）', () => {
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
  })

  it('种子词库 5 词条各完成时系统 18 形（perf+plup+futperf）', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerbPerfect(e)).toHaveLength(6)
      expect(generateLatinVerbPluperfect(e)).toHaveLength(6)
      expect(generateLatinVerbFuturePerfect(e)).toHaveLength(6)
    }
  })
})


function toMapFut(entry: LatinVerbEntry): Record<string, string> {
  const forms = generateLatinVerbFuture(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}

describe('拉丁动词 将来时主动态·直陈式 形态生成（切片6）', () => {
  it('第一变位法 amāre 将来时 6 形（āb 主题）', () => {
    const by = toMapFut({ lemma: 'amāre', conjugation: 1 })
    expect(by['1sg']).toBe('amābō')
    expect(by['2sg']).toBe('amābis')
    expect(by['3sg']).toBe('amābit')
    expect(by['1pl']).toBe('amābimus')
    expect(by['2pl']).toBe('amābitis')
    expect(by['3pl']).toBe('amābunt')
  })

  it('第二变位法 monēre 将来时 6 形（ēb 主题）', () => {
    const by = toMapFut({ lemma: 'monēre', conjugation: 2 })
    expect(by['1sg']).toBe('monēbō')
    expect(by['3sg']).toBe('monēbit')
    expect(by['3pl']).toBe('monēbunt')
  })

  it('第三变位法 regere 将来时 6 形（a/e 主题）', () => {
    const by = toMapFut({ lemma: 'regere', conjugation: 3 })
    expect(by['1sg']).toBe('regam')
    expect(by['2sg']).toBe('regēs')
    expect(by['3sg']).toBe('reget')
    expect(by['1pl']).toBe('regēmus')
    expect(by['2pl']).toBe('regētis')
    expect(by['3pl']).toBe('regent')
  })

  it('第四变位法 audīre 将来时 6 形（a/e 主题）', () => {
    const by = toMapFut({ lemma: 'audīre', conjugation: 4 })
    expect(by['1sg']).toBe('audiam')
    expect(by['2sg']).toBe('audiēs')
    expect(by['3sg']).toBe('audiet')
    expect(by['3pl']).toBe('audient')
  })

  it('第三变位法 -iō 变体 capere 将来时 6 形（插 i）', () => {
    const by = toMapFut({ lemma: 'capere', conjugation: 3, io: true })
    expect(by['1sg']).toBe('capiam')
    expect(by['2sg']).toBe('capiēs')
    expect(by['3sg']).toBe('capiet')
    expect(by['3pl']).toBe('capient')
  })
})

describe('拉丁动词反向还原 覆盖将来时（切片6）', () => {
  it('amābunt → amāre / 3pl / 将来时', () => {
    const a = analyzeLatinVerb('amābunt')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('fut')
  })

  it('regam → regere / 1sg / 将来时', () => {
    const a = analyzeLatinVerb('regam')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('1sg')
    expect(a!.tense).toBe('fut')
  })

  it('现在时/未完成时/完成时形态仍可被还原（回归，不破坏切片2/4/5）', () => {
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
    expect(analyzeLatinVerb('amāvērunt')!.tense).toBe('perf')
    expect(analyzeLatinVerb('amāverant')!.tense).toBe('plup')
    expect(analyzeLatinVerb('amāverō')!.tense).toBe('futperf')
  })

  it('种子词库 5 词条各将来时 6 形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerbFuture(e)).toHaveLength(6)
    }
  })
})


type PickedForm = { person: string; form: string }
function toMapPass(entry: LatinVerbEntry, fn: (e: LatinVerbEntry) => PickedForm[]): Record<string, string> {
  const forms = fn(entry)
  expect(forms).toHaveLength(6)
  const m: Record<string, string> = {}
  for (const f of forms) m[f.person] = f.form
  return m
}

describe('拉丁动词 被动态·直陈式 合成三时态 形态生成（切片7）', () => {
  it('第一变位法 amāre 被动态现在时 6 形', () => {
    const by = toMapPass({ lemma: 'amāre', conjugation: 1 }, generateLatinVerbPassivePresent)
    expect(by['1sg']).toBe('amor')
    expect(by['2sg']).toBe('amāris')
    expect(by['3sg']).toBe('amātur')
    expect(by['1pl']).toBe('amāmur')
    expect(by['2pl']).toBe('amāminī')
    expect(by['3pl']).toBe('amantur')
  })

  it('第三变位法 regere 被动态现在时 6 形', () => {
    const by = toMapPass({ lemma: 'regere', conjugation: 3 }, generateLatinVerbPassivePresent)
    expect(by['1sg']).toBe('regor')
    expect(by['2sg']).toBe('regeris')
    expect(by['3sg']).toBe('regitur')
    expect(by['3pl']).toBe('reguntur')
  })

  it('第四变位法 audīre 被动态现在时 6 形（ī 主题）', () => {
    const by = toMapPass({ lemma: 'audīre', conjugation: 4 }, generateLatinVerbPassivePresent)
    expect(by['1sg']).toBe('audior')
    expect(by['2sg']).toBe('audīris')
    expect(by['3sg']).toBe('audītur')
    expect(by['3pl']).toBe('audiuntur')
  })

  it('第三变位法 -iō 变体 capere 被动态现在时 6 形（2sg/2pl 无 i，与 4th 有别）', () => {
    const by = toMapPass({ lemma: 'capere', conjugation: 3, io: true }, generateLatinVerbPassivePresent)
    expect(by['1sg']).toBe('capior')
    expect(by['2sg']).toBe('caperis')
    expect(by['3sg']).toBe('capitur')
    expect(by['2pl']).toBe('capiminī')
    expect(by['3pl']).toBe('capiuntur')
  })

  it('amāre 被动态未完成时 6 形', () => {
    const by = toMapPass({ lemma: 'amāre', conjugation: 1 }, generateLatinVerbPassiveImperfect)
    expect(by['1sg']).toBe('amābar')
    expect(by['3sg']).toBe('amābātur')
    expect(by['3pl']).toBe('amābantur')
  })

  it('amāre 被动态将来时 6 形', () => {
    const by = toMapPass({ lemma: 'amāre', conjugation: 1 }, generateLatinVerbPassiveFuture)
    expect(by['1sg']).toBe('amābor')
    expect(by['3sg']).toBe('amābitur')
    expect(by['3pl']).toBe('amābuntur')
  })

  it('regere 被动态将来时 6 形（a/e 主题无 i）', () => {
    const by = toMapPass({ lemma: 'regere', conjugation: 3 }, generateLatinVerbPassiveFuture)
    expect(by['1sg']).toBe('regar')
    expect(by['3sg']).toBe('regētur')
    expect(by['3pl']).toBe('regentur')
  })
})

describe('拉丁动词反向还原 覆盖被动态（切片7）', () => {
  it('amantur → amāre / 3pl / 现在时 / 被动态', () => {
    const a = analyzeLatinVerb('amantur')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('pres')
    expect(a!.voice).toBe('pass')
  })

  it('regētur → regere / 3sg / 将来时 / 被动态', () => {
    const a = analyzeLatinVerb('regētur')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('3sg')
    expect(a!.tense).toBe('fut')
    expect(a!.voice).toBe('pass')
  })

  it('amābātur → amāre / 3sg / 未完成时 / 被动态', () => {
    const a = analyzeLatinVerb('amābātur')
    expect(a!.tense).toBe('imp')
    expect(a!.voice).toBe('pass')
  })

  it('主动态形态仍可被还原（回归，不破坏切片2/4/5/6）', () => {
    expect(analyzeLatinVerb('amant')!.voice).toBe('act')
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
    expect(analyzeLatinVerb('amāvērunt')!.tense).toBe('perf')
    expect(analyzeLatinVerb('amābunt')!.tense).toBe('fut')
  })

  it('种子词库 5 词条各被动态三时态 18 形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerbPassivePresent(e)).toHaveLength(6)
      expect(generateLatinVerbPassiveImperfect(e)).toHaveLength(6)
      expect(generateLatinVerbPassiveFuture(e)).toHaveLength(6)
    }
  })
})


describe('拉丁动词 现在虚拟式 形态生成（切片8）', () => {
  it('第一变位法 amāre 现在虚拟式 6 形（e 主题）', () => {
    const forms = generateLatinVerbSubjunctivePresent({ lemma: 'amāre', conjugation: 1 })
    expect(forms).toHaveLength(6)
    const by: Record<string, string> = {}
    for (const f of forms) { by[f.person] = f.form; expect(f.mood).toBe('sub') }
    expect(by['1sg']).toBe('amem')
    expect(by['2sg']).toBe('amēs')
    expect(by['3sg']).toBe('amet')
    expect(by['1pl']).toBe('amēmus')
    expect(by['2pl']).toBe('amētis')
    expect(by['3pl']).toBe('ament')
  })

  it('第二变位法 monēre 现在虚拟式 6 形（ea 主题）', () => {
    const forms = generateLatinVerbSubjunctivePresent({ lemma: 'monēre', conjugation: 2 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['1sg']).toBe('moneam')
    expect(by['3sg']).toBe('moneat')
    expect(by['3pl']).toBe('moneant')
  })

  it('第三变位法 regere 现在虚拟式 6 形（a 主题）', () => {
    const forms = generateLatinVerbSubjunctivePresent({ lemma: 'regere', conjugation: 3 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['1sg']).toBe('regam')
    expect(by['3sg']).toBe('regat')
    expect(by['3pl']).toBe('regant')
  })

  it('第四变位法 audīre 现在虚拟式 6 形（ia 主题）', () => {
    const forms = generateLatinVerbSubjunctivePresent({ lemma: 'audīre', conjugation: 4 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['1sg']).toBe('audiam')
    expect(by['3sg']).toBe('audiat')
    expect(by['3pl']).toBe('audiant')
  })

  it('第三变位法 -iō 变体 capere 现在虚拟式 6 形（ia 主题，插 i）', () => {
    const forms = generateLatinVerbSubjunctivePresent({ lemma: 'capere', conjugation: 3, io: true })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['1sg']).toBe('capiam')
    expect(by['3sg']).toBe('capiat')
    expect(by['3pl']).toBe('capiant')
  })
})

describe('拉丁动词 现在命令式 形态生成（切片8）', () => {
  it('第一变位法 amāre 现在命令式 仅 2sg/2pl', () => {
    const forms = generateLatinVerbImperativePresent({ lemma: 'amāre', conjugation: 1 })
    expect(forms).toHaveLength(2)
    const by: Record<string, string> = {}
    for (const f of forms) { by[f.person] = f.form; expect(f.mood).toBe('imp') }
    expect(by['2sg']).toBe('amā')
    expect(by['2pl']).toBe('amāte')
  })

  it('第二变位法 monēre 现在命令式', () => {
    const forms = generateLatinVerbImperativePresent({ lemma: 'monēre', conjugation: 2 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['2sg']).toBe('monē')
    expect(by['2pl']).toBe('monēte')
  })

  it('第三变位法 regere 现在命令式', () => {
    const forms = generateLatinVerbImperativePresent({ lemma: 'regere', conjugation: 3 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['2sg']).toBe('rege')
    expect(by['2pl']).toBe('regite')
  })

  it('第四变位法 audīre 现在命令式', () => {
    const forms = generateLatinVerbImperativePresent({ lemma: 'audīre', conjugation: 4 })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['2sg']).toBe('audī')
    expect(by['2pl']).toBe('audīte')
  })

  it('第三变位法 -iō 变体 capere 现在命令式（与第三变位法同形）', () => {
    const forms = generateLatinVerbImperativePresent({ lemma: 'capere', conjugation: 3, io: true })
    const by: Record<string, string> = {}
    for (const f of forms) by[f.person] = f.form
    expect(by['2sg']).toBe('cape')
    expect(by['2pl']).toBe('capite')
  })
})

describe('拉丁动词 现在不定式 形态生成（切片8）', () => {
  it('amāre 现在不定式 = lemma 本身（3sg 哨兵 person + mood=inf）', () => {
    const forms = generateLatinVerbInfinitivePresent({ lemma: 'amāre', conjugation: 1 })
    expect(forms).toHaveLength(1)
    const f = forms[0]
    expect(f.form).toBe('amāre')
    expect(f.mood).toBe('inf')
    expect(f.person).toBe('3sg')
    expect(f.tense).toBe('pres')
    expect(f.voice).toBe('act')
  })

  it('regere 现在不定式 = lemma 本身', () => {
    const f = generateLatinVerbInfinitivePresent({ lemma: 'regere', conjugation: 3 })[0]
    expect(f.form).toBe('regere')
    expect(f.mood).toBe('inf')
  })
})

describe('拉丁动词反向还原 覆盖 虚拟式/命令式/不定式（切片8）', () => {
  it('amem → amāre / 1sg / 现在时 / 虚拟式', () => {
    const a = analyzeLatinVerb('amem')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('1sg')
    expect(a!.tense).toBe('pres')
    expect(a!.mood).toBe('sub')
  })

  it('ament → amāre / 3pl / 现在时 / 虚拟式', () => {
    const a = analyzeLatinVerb('ament')
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.mood).toBe('sub')
  })

  it('regant → regere / 3pl / 现在时 / 虚拟式', () => {
    const a = analyzeLatinVerb('regant')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('3pl')
    expect(a!.mood).toBe('sub')
  })

  it('audiant → audīre / 3pl / 现在时 / 虚拟式', () => {
    const a = analyzeLatinVerb('audiant')
    expect(a!.lemma).toBe('audīre')
    expect(a!.person).toBe('3pl')
    expect(a!.mood).toBe('sub')
  })

  it('capiant → capere / 3pl / 现在时 / 虚拟式（-iō 变体）', () => {
    const a = analyzeLatinVerb('capiant')
    expect(a!.lemma).toBe('capere')
    expect(a!.io).toBe(true)
    expect(a!.person).toBe('3pl')
    expect(a!.mood).toBe('sub')
  })

  it('amā → amāre / 2sg / 现在时 / 命令式', () => {
    const a = analyzeLatinVerb('amā')
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('2sg')
    expect(a!.mood).toBe('imp')
  })

  it('amāte → amāre / 2pl / 现在时 / 命令式', () => {
    const a = analyzeLatinVerb('amāte')
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('2pl')
    expect(a!.mood).toBe('imp')
  })

  it('cape → capere / 2sg / 现在时 / 命令式（-iō 变体）', () => {
    const a = analyzeLatinVerb('cape')
    expect(a!.lemma).toBe('capere')
    expect(a!.person).toBe('2sg')
    expect(a!.mood).toBe('imp')
  })

  it('amāre → amāre / 现在时 / 不定式（lemma 本身即不定式）', () => {
    const a = analyzeLatinVerb('amāre')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.mood).toBe('inf')
    expect(a!.tense).toBe('pres')
    expect(a!.voice).toBe('act')
  })

  it('虚拟式 1sg 与将来时同形（拉丁固有歧义）→ 反向索引取将来时（文档化约束）', () => {
    const r = analyzeLatinVerb('regam')
    expect(r).not.toBeNull()
    expect(r!.lemma).toBe('regere')
    expect(r!.person).toBe('1sg')
    expect(r!.tense).toBe('fut')
  })

  it('主动/被动/各时态形态仍可被还原（回归，不破坏切片2/4/5/6/7）', () => {
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
    expect(analyzeLatinVerb('amāvērunt')!.tense).toBe('perf')
    expect(analyzeLatinVerb('amābunt')!.tense).toBe('fut')
    expect(analyzeLatinVerb('amantur')!.voice).toBe('pass')
  })

  it('种子词库 5 词条各 虚拟式6形/命令式2形/不定式1形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerbSubjunctivePresent(e)).toHaveLength(6)
      expect(generateLatinVerbImperativePresent(e)).toHaveLength(2)
      expect(generateLatinVerbInfinitivePresent(e)).toHaveLength(1)
    }
  })
})


describe('拉丁动词 未完成虚拟式 形态生成（切片8b）', () => {
  function toMapSubjImp(entry: LatinVerbEntry): Record<string, string> {
    const forms = generateLatinVerbSubjunctiveImperfect(entry)
    expect(forms).toHaveLength(6)
    const m: Record<string, string> = {}
    for (const f of forms) { m[f.person] = f.form; expect(f.mood).toBe('sub'); expect(f.tense).toBe('imp') }
    return m
  }

  it('第一变位法 amāre 未完成虚拟式 6 形（rē 主题）', () => {
    const by = toMapSubjImp({ lemma: 'amāre', conjugation: 1 })
    expect(by['1sg']).toBe('amārem')
    expect(by['2sg']).toBe('amārēs')
    expect(by['3sg']).toBe('amāret')
    expect(by['1pl']).toBe('amārēmus')
    expect(by['2pl']).toBe('amārētis')
    expect(by['3pl']).toBe('amārent')
  })

  it('第二变位法 monēre 未完成虚拟式 6 形（rē 主题）', () => {
    const by = toMapSubjImp({ lemma: 'monēre', conjugation: 2 })
    expect(by['1sg']).toBe('monērem')
    expect(by['3sg']).toBe('monēret')
    expect(by['3pl']).toBe('monērent')
  })

  it('第三变位法 regere 未完成虚拟式 6 形（erē 主题）', () => {
    const by = toMapSubjImp({ lemma: 'regere', conjugation: 3 })
    expect(by['1sg']).toBe('regerem')
    expect(by['2sg']).toBe('regerēs')
    expect(by['3sg']).toBe('regeret')
    expect(by['2pl']).toBe('regerētis')
    expect(by['3pl']).toBe('regerent')
  })

  it('第三变位法 -iō 变体 capere 未完成虚拟式 6 形（erē 主题，与 3rd 同形，不用 ia）', () => {
    const by = toMapSubjImp({ lemma: 'capere', conjugation: 3, io: true })
    expect(by['1sg']).toBe('caperem')
    expect(by['3sg']).toBe('caperet')
    expect(by['3pl']).toBe('caperent')
  })

  it('第四变位法 audīre 未完成虚拟式 6 形（rē 主题，与 1st/2nd 同形）', () => {
    const by = toMapSubjImp({ lemma: 'audīre', conjugation: 4 })
    expect(by['1sg']).toBe('audīrem')
    expect(by['3sg']).toBe('audīret')
    expect(by['3pl']).toBe('audīrent')
  })
})

describe('拉丁动词反向还原 覆盖 未完成虚拟式（切片8b）', () => {
  it('amārem → amāre / 1sg / 未完成时 / 虚拟式', () => {
    const a = analyzeLatinVerb('amārem')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('1sg')
    expect(a!.tense).toBe('imp')
    expect(a!.mood).toBe('sub')
  })

  it('amārent → amāre / 3pl / 未完成时 / 虚拟式', () => {
    const a = analyzeLatinVerb('amārent')
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('imp')
    expect(a!.mood).toBe('sub')
  })

  it('regerent → regere / 3pl / 未完成时 / 虚拟式', () => {
    const a = analyzeLatinVerb('regerent')
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('imp')
    expect(a!.mood).toBe('sub')
  })

  it('audīrent → audīre / 3pl / 未完成时 / 虚拟式', () => {
    const a = analyzeLatinVerb('audīrent')
    expect(a!.lemma).toBe('audīre')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('imp')
    expect(a!.mood).toBe('sub')
  })

  it('caperent → capere / 3pl / 未完成时 / 虚拟式（-iō 变体）', () => {
    const a = analyzeLatinVerb('caperent')
    expect(a!.lemma).toBe('capere')
    expect(a!.io).toBe(true)
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('imp')
    expect(a!.mood).toBe('sub')
  })

  it('现在时/未完成时/完成时/将来时/被动态/现在虚拟式形态仍可被还原（回归，不破坏切片2/4/5/6/7/8）', () => {
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
    expect(analyzeLatinVerb('amāvērunt')!.tense).toBe('perf')
    expect(analyzeLatinVerb('amābunt')!.tense).toBe('fut')
    expect(analyzeLatinVerb('amantur')!.voice).toBe('pass')
    expect(analyzeLatinVerb('amem')!.mood).toBe('sub')
  })

  it('种子词库 5 词条各 未完成虚拟式 6 形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(generateLatinVerbSubjunctiveImperfect(e)).toHaveLength(6)
    }
  })
})


describe('拉丁动词 被动态·完成时系统 分析形式（切片7b，分词 + sum）', () => {
  const AM: LatinVerbEntry = { lemma: 'amāre', conjugation: 1, passiveParticipleStem: 'amāt' }

  /** 取指定时态 + 指定性别下的 6 人称短语形态 */
  function byGenderTense(
    entry: LatinVerbEntry,
    tense: 'perf' | 'plup' | 'futperf',
    gender: LatinGender,
  ): Record<string, string> {
    const gen =
      tense === 'perf'
        ? generateLatinVerbPassivePerfect
        : tense === 'plup'
          ? generateLatinVerbPassivePluperfect
          : generateLatinVerbPassiveFuturePerfect
    const forms = gen(entry)
    expect(forms).toHaveLength(18) // 6 人称 × 3 性别
    const m: Record<string, string> = {}
    for (const f of forms) {
      expect(f.mood).toBe('ind')
      expect(f.voice).toBe('pass')
      expect(f.tense).toBe(tense)
      if (f.gender !== gender) continue
      m[f.person] = f.form
    }
    expect(Object.keys(m)).toHaveLength(6)
    return m
  }

  it('完成时被动 阳性 6 人称（amātus sum 类）', () => {
    const m = byGenderTense(AM, 'perf', 'm')
    expect(m['1sg']).toBe('amātus sum')
    expect(m['2sg']).toBe('amātus es')
    expect(m['3sg']).toBe('amātus est')
    expect(m['1pl']).toBe('amātī sumus')
    expect(m['2pl']).toBe('amātī estis')
    expect(m['3pl']).toBe('amātī sunt')
  })

  it('完成时被动 阴性 6 人称（amāta sum / amātae sumus）', () => {
    const m = byGenderTense(AM, 'perf', 'f')
    expect(m['1sg']).toBe('amāta sum')
    expect(m['3sg']).toBe('amāta est')
    expect(m['1pl']).toBe('amātae sumus')
    expect(m['3pl']).toBe('amātae sunt')
  })

  it('完成时被动 中性 3sg/3pl（amātum est / amāta sunt）', () => {
    const m = byGenderTense(AM, 'perf', 'n')
    expect(m['1sg']).toBe('amātum sum')
    expect(m['3sg']).toBe('amātum est')
    expect(m['3pl']).toBe('amāta sunt')
  })

  it('过去完成时被动 阳性（分词 + sum 未完成时 eram 类）', () => {
    const m = byGenderTense(AM, 'plup', 'm')
    expect(m['1sg']).toBe('amātus eram')
    expect(m['3sg']).toBe('amātus erat')
    expect(m['1pl']).toBe('amātī erāmus')
    expect(m['3pl']).toBe('amātī erant')
  })

  it('将来完成时被动 阳性（分词 + sum 将来时 erō 类）', () => {
    const m = byGenderTense(AM, 'futperf', 'm')
    expect(m['1sg']).toBe('amātus erō')
    expect(m['3sg']).toBe('amātus erit')
    expect(m['1pl']).toBe('amātī erimus')
    expect(m['3pl']).toBe('amātī erint')
  })

  it('第三变位法 regere 用第四主要部分 rēct-（不可规则派生）', () => {
    const m = byGenderTense(
      { lemma: 'regere', conjugation: 3, passiveParticipleStem: 'rēct' },
      'perf',
      'm',
    )
    expect(m['1sg']).toBe('rēctus sum')
    expect(m['3pl']).toBe('rēctī sunt')
  })

  it('缺第四主要部分时静默跳过、不崩', () => {
    const bare: LatinVerbEntry = { lemma: 'amāre', conjugation: 1 }
    expect(generateLatinVerbPassivePerfect(bare)).toHaveLength(0)
    expect(generateLatinVerbPassivePluperfect(bare)).toHaveLength(0)
    expect(generateLatinVerbPassiveFuturePerfect(bare)).toHaveLength(0)
    expect(generateLatinVerbPerfectPassiveParticiple(bare)).toHaveLength(0)
  })
})

describe('拉丁动词 完成时被动分词 单词形态（切片7b，mood=ptc）', () => {
  it('amāt- 生成 6 形（3 性别 × 2 数，主格）', () => {
    const forms = generateLatinVerbPerfectPassiveParticiple({
      lemma: 'amāre',
      conjugation: 1,
      passiveParticipleStem: 'amāt',
    })
    expect(forms).toHaveLength(6)
    const list = forms.map((f) => f.form)
    expect(list).toContain('amātus')
    expect(list).toContain('amāta')
    expect(list).toContain('amātum')
    expect(list).toContain('amātī')
    expect(list).toContain('amātae')
    for (const f of forms) {
      expect(f.mood).toBe('ptc')
      expect(f.voice).toBe('pass')
      expect(f.tense).toBe('perf')
      expect(f.person).toBe('3sg') // 分词无人称，沿用不定式同样的哨兵
    }
  })
})

describe('拉丁动词反向还原 覆盖 被动态完成时系统（切片7b）', () => {
  it('短语 amātus sum → amāre / 1sg / 完成时 / 被动态 / 阳性', () => {
    const a = analyzeLatinVerb('amātus sum')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.person).toBe('1sg')
    expect(a!.tense).toBe('perf')
    expect(a!.voice).toBe('pass')
    expect(a!.mood).toBe('ind')
    expect(a!.gender).toBe('m')
  })

  it('短语 rēcta sunt → regere / 3pl / 完成时 / 被动态 / 中性', () => {
    const a = analyzeLatinVerb('rēcta sunt')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('regere')
    expect(a!.person).toBe('3pl')
    expect(a!.tense).toBe('perf')
    expect(a!.voice).toBe('pass')
    expect(a!.gender).toBe('n')
  })

  it('分词单词 amātus → amāre / ptc / 阳性单数（查词弹层按词消费）', () => {
    const a = analyzeLatinVerb('amātus')
    expect(a).not.toBeNull()
    expect(a!.lemma).toBe('amāre')
    expect(a!.mood).toBe('ptc')
    expect(a!.gender).toBe('m')
    expect(a!.number).toBe('sg')
  })

  it('拉丁固有歧义：amāta 先入为阴性单数（与中性复数同形）', () => {
    const a = analyzeLatinVerb('amāta')
    expect(a!.mood).toBe('ptc')
    expect(a!.gender).toBe('f')
    expect(a!.number).toBe('sg')
  })

  it('前序切片形态仍可还原（回归，不破坏切片2/4/5/6/7/8/8b）', () => {
    expect(analyzeLatinVerb('amant')!.tense).toBe('pres')
    expect(analyzeLatinVerb('amābant')!.tense).toBe('imp')
    expect(analyzeLatinVerb('amāvērunt')!.tense).toBe('perf')
    expect(analyzeLatinVerb('amābunt')!.tense).toBe('fut')
    expect(analyzeLatinVerb('amantur')!.voice).toBe('pass')
    expect(analyzeLatinVerb('amem')!.mood).toBe('sub')
    expect(analyzeLatinVerb('amārem')!.mood).toBe('sub')
  })

  it('种子词库 5 词条均带第四主要部分，三时态各 18 形', () => {
    expect(LATIN_VERB_SEED_LEXICON).toHaveLength(5)
    for (const e of LATIN_VERB_SEED_LEXICON) {
      expect(e.passiveParticipleStem).toBeTruthy()
      expect(generateLatinVerbPassivePerfect(e)).toHaveLength(18)
      expect(generateLatinVerbPassivePluperfect(e)).toHaveLength(18)
      expect(generateLatinVerbPassiveFuturePerfect(e)).toHaveLength(18)
      expect(generateLatinVerbPerfectPassiveParticiple(e)).toHaveLength(6)
    }
  })
})
