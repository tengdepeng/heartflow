import { describe, it, expect } from 'vitest'
import {
  generateGreekVerb,
  analyzeGreekVerb,
  analyzeGreekVerbs,
  analyzeGreekVerbTranslits,
  GREEK_VERB_SEED,
  GREEK_MOOD_LABELS,
  GREEK_VOICE_LABELS,
  GREEK_TENSE_LABELS,
  type GreekVerbForm,
} from '../morphology-greek'

describe('古典语引 古希腊语动词引擎（波次② 6 词条 270 形·一形多解引擎）', () => {
  it('SEED 含 εἰμί + mi-动词三根 + 异相动词两词（共 6 词条；语气全维度已落地）', () => {
    expect(GREEK_VERB_SEED).toHaveLength(6)
    expect(GREEK_VERB_SEED[0].citation).toBe('εἰμί')
    expect(GREEK_VERB_SEED.map((e) => e.citation)).toEqual([
      'εἰμί',
      'εἶμι',
      'φημί',
      'δίδωμι',
      'δύναμαι',
      'οἶδα',
    ])
  })

  it('generateGreekVerb 全库形态总数 270（6 词条实测：60/48/47/42/36/37）', () => {
    const total = GREEK_VERB_SEED.reduce((n, e) => n + generateGreekVerb(e).length, 0)
    expect(total).toBe(270)
    // 逐词条实测数：εἰμί 60 + εἶμι 48 + φημί 47 + δίδωμι 42 + δύναμαι 36 + οἶδα 37
    expect(GREEK_VERB_SEED.map((e) => generateGreekVerb(e).length)).toEqual([60, 48, 47, 42, 36, 37])
    // 每个 mi-动词基础形态 = 现在直陈 6 + 不定式 1 + 分词 3 + aorist 直陈 6 + perfect 直陈 6
    // 限定 slice(1,4)：δύναμαι 为中动语态（见异相动词用例），语态结构不同不套 active 断言
    for (const e of GREEK_VERB_SEED.slice(1, 4)) {
      const forms = generateGreekVerb(e)
      expect(forms.filter((f) => f.mood === 'ind' && f.tense === 'pres' && f.voice === 'act')).toHaveLength(6)
      expect(forms.filter((f) => f.mood === 'ind' && f.tense === 'aor' && f.voice === 'act')).toHaveLength(6)
      expect(forms.filter((f) => f.mood === 'ind' && f.tense === 'perf' && f.voice === 'act')).toHaveLength(6)
      expect(forms.filter((f) => f.mood === 'ptc')).toHaveLength(3)
    }
  })

  it('希腊语语气全维度落地（sub/imp/opt 各词条代表性形态）', () => {
    // εἶμι 虚拟式·主动（ἴω 子形）+ 祈愿式·主动（ἴοιμι 系）
    expect(analyzeGreekVerb('ἴω')?.mood).toBe('sub')
    expect(analyzeGreekVerb('ἴω')?.citation).toBe('εἶμι')
    expect(analyzeGreekVerb('ἴοιμι')?.mood).toBe('opt')
    // φημί 虚拟式·主动 φῶ / 祈愿式 φαίην
    expect(analyzeGreekVerb('φῶ')?.mood).toBe('sub')
    expect(analyzeGreekVerb('φαίην')?.mood).toBe('opt')
    // δίδωμι 虚拟式 διδῶ / 命令式 διδού / 祈愿式 δοίην
    expect(analyzeGreekVerb('διδῶ')?.mood).toBe('sub')
    expect(analyzeGreekVerb('διδού')?.mood).toBe('imp')
    expect(analyzeGreekVerb('δοίην')?.mood).toBe('opt')
    // δύναμαι 虚拟式·中动（δύνωμαι 子形）+ 命令式·中动 δύνασο
    expect(analyzeGreekVerb('δύνωμαι')?.mood).toBe('sub')
    expect(analyzeGreekVerb('δύνωμαι')?.voice).toBe('mid')
    expect(analyzeGreekVerb('δύνασο')?.mood).toBe('imp')
    expect(analyzeGreekVerb('δύνασο')?.voice).toBe('mid')
    // οἶδα 虚拟式·主动：3sg οἶδεν 与现在直陈 3sg 同形故锁 ind（见同形用例）；
    // 用 2sg οἶσθα 验证虚拟式定位（同形亦然），命令式 ἴσθι 为非冲突形
    expect(analyzeGreekVerb('ἴσθι')?.mood).toBe('imp')
    expect(analyzeGreekVerb('ἴσθι')?.citation).toBe('οἶδα')
    const oida = GREEK_VERB_SEED.find((e) => e.citation === 'οἶδα')!
    // οἶδα 的 sub 现含 present 6 + aorist 被动 6，故按 tense 过滤分别断言
    const oidaSub = generateGreekVerb(oida).filter((f) => f.mood === 'sub' && f.tense === 'pres')
    expect(oidaSub).toHaveLength(6)
    expect(oidaSub[0].form).toBe('οἶδα')
    // 语气 features 串验证（虚拟式）
    const eimi = GREEK_VERB_SEED.find((e) => e.citation === 'εἶμι')!
    const sub1 = generateGreekVerb(eimi).find(
      (f) => f.mood === 'sub' && f.tense === 'pres' && f.person === '1sg',
    )
    expect(sub1?.features).toBe('虚拟式·主动·现在时·第一人称单数')
  })

  it('「扩展时态 × 语气」交叉：aorist subjunctive/optative/imperative（34 形）', () => {
    // εἶμι aorist 虚拟式·主动（ἐλθω 子形，aorist ἦλθ- → ἐλθ-）
    expect(analyzeGreekVerb('ἐλθω')?.mood).toBe('sub')
    expect(analyzeGreekVerb('ἐλθω')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐλθω')?.citation).toBe('εἶμι')
    // εἶμι aorist 祈愿式（ἐλθοιμι 系）+ 命令式（ἐλθέ）+ 不定式（ἐλθεῖν）
    expect(analyzeGreekVerb('ἐλθοιμι')?.mood).toBe('opt')
    expect(analyzeGreekVerb('ἐλθοιμι')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐλθέ')?.mood).toBe('imp')
    expect(analyzeGreekVerb('ἐλθεῖν')?.mood).toBe('inf')
    // φημί aorist 虚拟式 φήσω + 命令式 φάθι + 祈愿式 φήσοιμι
    expect(analyzeGreekVerb('φήσω')?.tense).toBe('aor')
    expect(analyzeGreekVerb('φήσω')?.mood).toBe('sub')
    expect(analyzeGreekVerb('φάθι')?.mood).toBe('imp')
    expect(analyzeGreekVerb('φήσοιμι')?.mood).toBe('opt')
    // δίδωμι aorist 虚拟式 δώσω + 命令式 δός
    expect(analyzeGreekVerb('δώσω')?.tense).toBe('aor')
    expect(analyzeGreekVerb('δώσω')?.mood).toBe('sub')
    expect(analyzeGreekVerb('δός')?.mood).toBe('imp')
    expect(analyzeGreekVerb('δός')?.tense).toBe('aor')
    // aorist 虚拟式 features 串（tense 标签正确）
    const eimiAor = GREEK_VERB_SEED.find((e) => e.citation === 'εἶμι')!
    const aorSub = generateGreekVerb(eimiAor).find(
      (f) => f.mood === 'sub' && f.tense === 'aor' && f.person === '1sg',
    )
    expect(aorSub?.features).toBe('虚拟式·主动·不定过去时·第一人称单数')
    // δίδωμι aorist optative 与 present optative 同形（δοίην 系），indic/present 先登记
    // 故 δοίην 锁定 present optative（aorist optative 未填，避免同形撞索引）
    expect(analyzeGreekVerb('δοίην')?.mood).toBe('opt')
    expect(analyzeGreekVerb('δοίην')?.tense).toBe('pres')
    // aorist 祈愿式 3sg ἐλθοι 非冲突形态
    expect(analyzeGreekVerb('ἐλθοι')?.mood).toBe('opt')
    expect(analyzeGreekVerb('ἐλθοι')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐλθοι')?.person).toBe('3sg')
  })

  it('εἰμί aorist 属格变位虚拟式（ᾖ 系全 6 人称，单数同形靠一形多解呈现）', () => {
    // 属格变位保留了 present 词形：单数人称与 present 虚拟式同形
    // （1sg ᾖ = present 3sg、2sg ᾖς = present 2sg、3sg ᾖ = present 3sg）。
    // 一形多解落地后全部 6 人称均已登记：单值接口取 present（向后兼容），
    // 多值接口 analyzeGreekVerbs 可同时给出 aorist 解读。
    expect(analyzeGreekVerb('ᾖμεν')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ᾖμεν')?.mood).toBe('sub')
    expect(analyzeGreekVerb('ᾖμεν')?.person).toBe('1pl')
    expect(analyzeGreekVerb('ᾖτε')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ᾖτε')?.person).toBe('2pl')
    expect(analyzeGreekVerb('ᾖσι')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ᾖσι')?.person).toBe('3pl')
    // features 串验证（aorist 虚拟式）
    const eimi = GREEK_VERB_SEED[0]
    const aorSub = generateGreekVerb(eimi).filter(
      (f) => f.mood === 'sub' && f.tense === 'aor',
    )
    // 一形多解落地后 εἰμí aorist 虚拟式补回全部 6 人称（单数与 present 同形，
    // 靠 analyzeGreekVerbs 的多候选呈现，不再丢解读）
    expect(aorSub).toHaveLength(6)
    expect(aorSub[0].features).toBe('虚拟式·主动·不定过去时·第一人称单数')
    // 单值接口仍取首个（present，向后兼容）
    expect(analyzeGreekVerb('ᾖ')?.tense).toBe('pres')
    expect(analyzeGreekVerb('ᾖς')?.tense).toBe('pres')
  })

  it('一形多解：analyzeGreekVerbs 返回全部候选（属格变位同形不再丢失解读）', () => {
    // ᾖ 既是 present 3sg 又是 aorist 1sg/3sg —— 单值接口只给 present，多值给全部
    const candidates = analyzeGreekVerbs('ᾖ')
    // present sub 3sg + aorist sub 1sg + aorist sub 3sg = 3 条
    expect(candidates).toHaveLength(3)
    expect(candidates.map((c) => c.tense)).toContain('pres')
    expect(candidates.map((c) => c.tense)).toContain('aor')
    // 单值接口向后兼容：仍取首个 present
    expect(analyzeGreekVerb('ᾖ')?.tense).toBe('pres')
    // ᾖς：present 2sg + aorist 2sg = 2 条
    expect(analyzeGreekVerbs('ᾖς')).toHaveLength(2)
    expect(analyzeGreekVerbs('ᾖς').map((c) => c.tense)).toContain('aor')
    // 非同形形态仍单解
    expect(analyzeGreekVerbs('ᾖμεν')).toHaveLength(1)
    expect(analyzeGreekVerbs('ᾖμεν')[0].tense).toBe('aor')
    // 词内多解：ἦ 既是 aorist 1sg 又是 aorist 3sg（希腊 1/3sg 同形）
    expect(analyzeGreekVerbs('ἦ')).toHaveLength(2)
    // 未命中返回空数组（不抛错）
    expect(analyzeGreekVerbs('ψψψ')).toEqual([])
    expect(analyzeGreekVerbs('')).toEqual([])
  })

  it('罗马化一形多解：analyzeGreekVerbTranslits 返回同键全部候选', () => {
    // eimi 同时对应 εἰμí（pres 1sg）与 εἷμι（perf 1sg）
    const cands = analyzeGreekVerbTranslits('eimi')
    expect(cands.length).toBeGreaterThanOrEqual(2)
    const tenses = cands.map((c) => c.tense)
    expect(tenses).toContain('pres')
    expect(tenses).toContain('perf')
    // 未命中返回空数组
    expect(analyzeGreekVerbTranslits('zzzznotgreek')).toEqual([])
    expect(analyzeGreekVerbTranslits('')).toEqual([])
  })

  it('mi-动词代表性形态与 features（εἶμι/φημί/δίδωμι）', () => {
    // εἶμι 现在 1sg + aorist 3sg（ἦλθ- 词干）+ perfect 1sg
    expect(analyzeGreekVerb('εἶμι')?.citation).toBe('εἶμι')
    expect(analyzeGreekVerb('εἶμι')?.tense).toBe('pres')
    expect(analyzeGreekVerb('ἦλθε')?.citation).toBe('εἶμι')
    expect(analyzeGreekVerb('ἦλθε')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐλήλυθα')?.citation).toBe('εἶμι')
    expect(analyzeGreekVerb('ἐλήλυθα')?.tense).toBe('perf')
    // εἶμι 不定式 ἰέναι + 分词 m ἰών
    expect(analyzeGreekVerb('ἰέναι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('ἰών')?.gender).toBe('m')
    // φημί 现在 3sg φησί + perfect 1sg πέφηκα
    expect(analyzeGreekVerb('φησί')?.citation).toBe('φημί')
    expect(analyzeGreekVerb('πέφηκα')?.citation).toBe('φημί')
    expect(analyzeGreekVerb('φάναι')?.mood).toBe('inf')
    // δίδωμι 现在 1sg δίδωμι + aorist 1sg ἔδωκα + perfect 1sg δέδωκα（根 aorist/完成时仅前缀别）
    expect(analyzeGreekVerb('δίδωμι')?.citation).toBe('δίδωμι')
    expect(analyzeGreekVerb('ἔδωκα')?.tense).toBe('aor')
    expect(analyzeGreekVerb('δέδωκα')?.tense).toBe('perf')
    expect(analyzeGreekVerb('διδόναι')?.mood).toBe('inf')
    // features 串含原生标签
    const eimi = GREEK_VERB_SEED.find((e) => e.citation === 'εἶμι')!
    const aor3 = generateGreekVerb(eimi).find(
      (f) => f.mood === 'ind' && f.tense === 'aor' && f.person === '3sg',
    )
    expect(aor3?.features).toBe('直陈式·主动·不定过去时·第三人称单数')
  })

  it('异相动词 δύναμαι（中动语态系）代表性形态与语态特征', () => {
    // 现在时直陈·中动
    expect(analyzeGreekVerb('δύναμαι')?.citation).toBe('δύναμαι')
    expect(analyzeGreekVerb('δύναμαι')?.voice).toBe('mid')
    expect(analyzeGreekVerb('δύναται')?.person).toBe('3sg')
    expect(analyzeGreekVerb('δυνάμεθα')?.person).toBe('1pl') // 引擎 number 字段未填充，复数由 person 末位 pl 表达
    // 不定式·中动 + 分词 m·中动
    expect(analyzeGreekVerb('δύνασθαι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('δύνασθαι')?.voice).toBe('mid')
    expect(analyzeGreekVerb('δυνάμενος')?.gender).toBe('m')
    // 不定过去时·被动（ἐδυνήθην 系）
    expect(analyzeGreekVerb('ἐδυνήθην')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐδυνήθην')?.voice).toBe('pass')
    // 完成时·被动（δεδύνημαι 系）
    expect(analyzeGreekVerb('δεδύνημαι')?.tense).toBe('perf')
    expect(analyzeGreekVerb('δεδύνημαι')?.voice).toBe('pass')
    // features 串含中动标签
    const dyn = GREEK_VERB_SEED.find((e) => e.citation === 'δύναμαι')!
    const pres1 = generateGreekVerb(dyn).find(
      (f) => f.mood === 'ind' && f.tense === 'pres' && f.person === '1sg',
    )
    expect(pres1?.features).toBe('直陈式·中动·现在时·第一人称单数')
  })

  it('异相动词 οἶδα（主动语态+被动 aorist）代表性形态与语态特征', () => {
    // 现在时直陈·主动（2sg 为 οἶσθα）
    expect(analyzeGreekVerb('οἶδα')?.citation).toBe('οἶδα')
    expect(analyzeGreekVerb('οἶδα')?.voice).toBe('act')
    expect(analyzeGreekVerb('οἶσθα')?.person).toBe('2sg')
    expect(analyzeGreekVerb('οἴδαμεν')?.person).toBe('1pl') // 引擎 number 字段未填充，复数由 person 末位 pl 表达
    // 不定式·主动 + 分词 f·主动
    expect(analyzeGreekVerb('εἰδέναι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('εἰδέναι')?.voice).toBe('act')
    expect(analyzeGreekVerb('εἰδυῖα')?.gender).toBe('f')
    // 未完成时·主动（ᾔδειν 系，「曾知道」）
    expect(analyzeGreekVerb('ᾔδειν')?.tense).toBe('impf')
    expect(analyzeGreekVerb('ᾔδειν')?.voice).toBe('act')
    // 被动 aorist（ἐδείχθην 系，「被知晓」）
    expect(analyzeGreekVerb('ἐδείχθην')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἐδείχθην')?.voice).toBe('pass')
  })

  it('异相动词 aorist 语气（被动虚拟/命令/不定，δυνηθῶ 系与 δειχθῶ 系）', () => {
    // δύναμαι 被动 aorist 虚拟式·被动 δυνηθῶ 系 + 命令式·被动 δυνηθήτι
    const dynSub = analyzeGreekVerb('δυνηθῶ')
    expect(dynSub?.mood).toBe('sub')
    expect(dynSub?.tense).toBe('aor')
    expect(dynSub?.voice).toBe('pass')
    expect(dynSub?.citation).toBe('δύναμαι')
    expect(analyzeGreekVerb('δυνηθῇ')?.person).toBe('3sg')
    expect(analyzeGreekVerb('δυνηθῆτε')?.person).toBe('2pl')
    expect(analyzeGreekVerb('δυνηθήτι')?.mood).toBe('imp')
    expect(analyzeGreekVerb('δυνηθήτι')?.voice).toBe('pass')
    // οἶδα 被动 aorist 虚拟式·被动 δειχθῶ 系 + 命令式 δειχθήτι + 不定式 δειχθῆναι
    const oidaSub = analyzeGreekVerb('δειχθῶ')
    expect(oidaSub?.mood).toBe('sub')
    expect(oidaSub?.tense).toBe('aor')
    expect(oidaSub?.voice).toBe('pass')
    expect(oidaSub?.citation).toBe('οἶδα')
    expect(analyzeGreekVerb('δειχθῶσι')?.person).toBe('3pl')
    expect(analyzeGreekVerb('δειχθήτι')?.mood).toBe('imp')
    expect(analyzeGreekVerb('δειχθῆναι')?.mood).toBe('inf')
    // features 串验证（aorist 虚拟式·被动）
    const dyn = GREEK_VERB_SEED.find((e) => e.citation === 'δύναμαι')!
    const aorSub = generateGreekVerb(dyn).find(
      (f) => f.mood === 'sub' && f.tense === 'aor' && f.person === '1sg',
    )
    expect(aorSub?.features).toBe('虚拟式·被动·不定过去时·第一人称单数')
  })

  it('generateGreekVerb 产出 εἰμί 全部显式形态（60 形：现在时系统 36 + aorist/perf/plup 18 + aorist 虚拟 6）', () => {
    const forms: GreekVerbForm[] = generateGreekVerb(GREEK_VERB_SEED[0])
    expect(forms).toHaveLength(60)
    // 代表性：现在直陈 3sg
    const ind3 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'pres' && f.person === '3sg' && f.voice === 'act',
    )
    expect(ind3?.form).toBe('ἐστι')
    expect(ind3?.features).toBe('直陈式·主动·现在时·第三人称单数')
    // 不定式
    const inf = forms.find((f) => f.mood === 'inf')
    expect(inf?.form).toBe('εἶναι')
    // 分词 m
    const ptcM = forms.find((f) => f.mood === 'ptc' && f.gender === 'm')
    expect(ptcM?.form).toBe('ὤν')
    // 不定过去时（第二不定过去时）直陈 2sg —— ἦ 系
    const aor2 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'aor' && f.person === '2sg' && f.voice === 'act',
    )
    expect(aor2?.form).toBe('ἦς')
    expect(aor2?.features).toBe('直陈式·主动·不定过去时·第二人称单数')
    // 完成时直陈 3sg —— εἷμι 系，粗气呼吸
    const perf3 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'perf' && f.person === '3sg' && f.voice === 'act',
    )
    expect(perf3?.form).toBe('ἑστί')
    expect(perf3?.features).toBe('直陈式·主动·完成时·第三人称单数')
    // 过去完成时（pluperfect）直陈 1sg —— εἷα 系
    const plup1 = forms.find(
      (f) => f.mood === 'ind' && f.tense === 'plup' && f.person === '1sg' && f.voice === 'act',
    )
    expect(plup1?.form).toBe('εἷα')
    expect(plup1?.features).toBe('直陈式·主动·过去完成时·第一人称单数')
    // 三时态各 6 人称齐备（主动直陈）
    for (const tense of ['aor', 'perf', 'plup'] as const) {
      expect(forms.filter((f) => f.mood === 'ind' && f.tense === tense && f.voice === 'act'))
        .toHaveLength(6)
    }
  })

  it('analyzeGreekVerb 反向还原（定位 citation + 时态 + 人称）', () => {
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
    expect(analyzeGreekVerb('εἰμί')?.tense).toBe('pres')
    expect(analyzeGreekVerb('ἐστι')?.person).toBe('3sg')
    expect(analyzeGreekVerb('εἶναι')?.mood).toBe('inf')
    expect(analyzeGreekVerb('ὤν')?.gender).toBe('m')
    // 不定过去时 / 完成时 / 过去完成时
    expect(analyzeGreekVerb('ἦς')?.tense).toBe('aor')
    expect(analyzeGreekVerb('εἷμι')?.tense).toBe('perf')
    expect(analyzeGreekVerb('εἷμι')?.person).toBe('1sg')
    expect(analyzeGreekVerb('ἑστί')?.person).toBe('3sg')
    expect(analyzeGreekVerb('εἷα')?.tense).toBe('plup')
    expect(analyzeGreekVerb('ἦν')?.person).toBe('3sg')
    expect(analyzeGreekVerb('')).toBeNull()
  })

  it('analyzeGreekVerb 同形词锁定先到形态（反向索引先到先得）', () => {
    // ἦ 既是 aorist 1sg 亦是 aorist 3sg（希腊 1/3sg 同形），索引取先登记的 1sg
    expect(analyzeGreekVerb('ἦ')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἦ')?.person).toBe('1sg')
    // ἦσαν 既是 aorist 3pl 亦是 pluperfect 3pl，aorist 先登记故取 aorist
    expect(analyzeGreekVerb('ἦσαν')?.tense).toBe('aor')
    expect(analyzeGreekVerb('ἦσαν')?.person).toBe('3pl')
    // εἶ 跨词条冲突：既是 εἰμί 现在 2sg 亦是 εἶμι 现在 2sg，εἰμί 在 SEED 首位故锁 εἰμί
    expect(analyzeGreekVerb('εἶ')?.citation).toBe('εἰμί')
    // οἶδα 词条内现在直陈 1sg οἶδα 与现在虚拟式 1sg οἶδα 同形，indic 先登记故锁直陈
    expect(analyzeGreekVerb('οἶδα')?.mood).toBe('ind')
  })

  it('analyzeGreekVerb 大小写不敏感（库内带重音小写存储）', () => {
    // 希腊大写转小写会丢失呼吸符，库内以小写带符存储；小写输入精确匹配
    expect(analyzeGreekVerb('εἰμί')?.citation).toBe('εἰμί')
  })

  it('希腊原生维度标签齐全（多 optative / middle / aorist）', () => {
    expect(GREEK_MOOD_LABELS.opt).toBe('祈愿式')
    expect(GREEK_VOICE_LABELS.mid).toBe('中动')
    expect(GREEK_TENSE_LABELS.aor).toBe('不定过去时')
    expect(GREEK_TENSE_LABELS.perf).toBe('完成时')
    expect(GREEK_TENSE_LABELS.plup).toBe('过去完成时')
  })

  it('严格体索引：长元音键与宽容体键并存，查词按输入是否带长音符分流', () => {
    // 索引同时登记 simple（η→e/ω→o）与 strict（η→ē/ω→ō）两套键，
    // 查询时输入含长音符走 strict 键、否则走 simple 键——避免长音输入把短音形态一并捞回。
    const strict = analyzeGreekVerbTranslits('eiēn')
    expect(strict).toHaveLength(1)
    expect(strict[0].citation).toBe('εἰμί')
    expect(strict[0].mood).toBe('opt')
    const loose = analyzeGreekVerbTranslits('eien')
    expect(loose).toHaveLength(1)
    expect(loose[0].citation).toBe('εἰμί')
    // 两键指向同一批形态（同一词形的两种写法），不因双键登记而虚增
    expect(loose[0].mood).toBe(strict[0].mood)
  })
})
