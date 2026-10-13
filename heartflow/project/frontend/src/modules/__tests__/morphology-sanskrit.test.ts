import { describe, it, expect } from 'vitest'
import {
  generateSanskritVerb,
  analyzeSanskritVerb,
  analyzeSanskritVerbs,
  analyzeSanskritVerbsWithSandhi,
  splitSanskritSandhi,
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

  it('generateSanskritVerb 产出全部显式形态（142 形，含双数 du + 自善 ātmanepada + √bhū opt/imp + √bhū aorist + √kṛ imp/opt + √as/√vid 完成时）', () => {
    const all: SanskritVerbForm[] = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p))
    expect(all).toHaveLength(142)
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

  it('双数 dual：as/bhū/kṛ 现在时直陈·他善补全 sg/du/pl（梵语独有数）', () => {
    // √as（class 2 athematic）双数弱化形 svaḥ/sthaḥ/staḥ（Whitney）
    expect(analyzeSanskritVerbs('svaḥ').map((a) => `${a.root}/${a.purusha}/${a.number}`)).toEqual(['as/1/du'])
    expect(analyzeSanskritVerbs('sthaḥ').map((a) => `${a.root}/${a.purusha}/${a.number}`)).toEqual(['as/2/du'])
    expect(analyzeSanskritVerbs('staḥ').map((a) => `${a.root}/${a.purusha}/${a.number}`)).toEqual(['as/3/du'])
    // √bhū（class 1）双数规则形
    expect(analyzeSanskritVerb('bhavāvaḥ')?.root).toBe('bhū')
    expect(analyzeSanskritVerb('bhavāvaḥ')?.number).toBe('du')
    expect(analyzeSanskritVerb('bhavāvaḥ')?.purusha).toBe('1')
    // √kṛ（class 8）双数
    expect(analyzeSanskritVerb('kurutaḥ')?.root).toBe('kṛ')
    expect(analyzeSanskritVerb('kurutaḥ')?.number).toBe('du')
    expect(analyzeSanskritVerb('kurutaḥ')?.purusha).toBe('3')
    // features 标注含「双数」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'svaḥ')
    expect(f?.features).toContain('双数')
  })

  it('自善 ātmanepada 现在时直陈：√bhū thematic 全九形 + √kṛ class-8 标准范式（绝不编造，仅填权威形）', () => {
    // √bhū（第1类 thematic）自善词尾 -e/-ase/-ate、du -āvahe/-ethe/-ete、pl -āmahe/-adhve/-ante
    expect(analyzeSanskritVerb('bhave')?.voice).toBe('atm')
    expect(analyzeSanskritVerb('bhave')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('bhavase')?.purusha).toBe('2')
    expect(analyzeSanskritVerb('bhavate')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('bhavate')?.voice).toBe('atm')
    expect(analyzeSanskritVerb('bhavāvahe')?.number).toBe('du')
    expect(analyzeSanskritVerb('bhavete')?.number).toBe('du')
    expect(analyzeSanskritVerb('bhavadhve')?.number).toBe('pl')
    expect(analyzeSanskritVerb('bhavante')?.purusha).toBe('3')
    // √kṛ（第8类 class-8）自善：kurv- 干（1pl 弱干 kurm-āmahe→kurmahe），标准范式 Whitney §669
    expect(analyzeSanskritVerb('kurve')?.voice).toBe('atm')
    expect(analyzeSanskritVerb('kurve')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('kurvaṣe')?.purusha).toBe('2')
    expect(analyzeSanskritVerb('kurute')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('kurute')?.voice).toBe('atm')
    expect(analyzeSanskritVerb('kurvāvahe')?.number).toBe('du')
    expect(analyzeSanskritVerb('kurvete')?.number).toBe('du')
    expect(analyzeSanskritVerb('kurmahe')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('kurmahe')?.number).toBe('pl')
    expect(analyzeSanskritVerb('kurvante')?.purusha).toBe('3')
    // features 标注含「自善（中动）」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'bhavate')
    expect(f?.features).toContain('自善（中动）')
    // 自善形不与他善同形（库内无重复条目）
    expect(analyzeSanskritVerbs('bhavate')).toHaveLength(1)
    expect(analyzeSanskritVerbs('kurute')).toHaveLength(1)
  })

  it('√bhū 虚拟式·命令式（opt/imp）：para 全九形 + ātm 除存疑形外，SEED 新增 34 形（85→119）', () => {
    // 虚拟式 opt（stem bháve-，第1类 thematic 规则范式）
    expect(analyzeSanskritVerb('bhaveyam')?.mood).toBe('opt')
    expect(analyzeSanskritVerb('bhaveyam')?.voice).toBe('para')
    expect(analyzeSanskritVerb('bhaveyam')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('bhaveyus')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('bhaveyus')?.number).toBe('pl')
    expect(analyzeSanskritVerb('bhaveran')?.voice).toBe('atm')
    expect(analyzeSanskritVerb('bhaveran')?.purusha).toBe('3')
    // 命令式 imp（stem bhava-）
    expect(analyzeSanskritVerb('bhavāni')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('bhavāni')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('bhavatu')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('bhavatu')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('bhavatu')?.voice).toBe('para')
    expect(analyzeSanskritVerb('bhavantām')?.mood).toBe('imp')
    // 同形合法多解：bhavatām 同时命中 imp para 3du / imp ātm 3sg / imp ātm 3du（不同 voice/number，非虚增）
    expect(analyzeSanskritVerbs('bhavatām').length).toBeGreaterThanOrEqual(2)
    // features 标注含「虚拟式」/「命令式」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'bhaveyam')
    expect(f?.features).toContain('祈愿式')
    const f2 = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'bhavāni')
    expect(f2?.features).toContain('命令式')
  })

  it('√bhū 不定过去时（aorist, root aorist）：para 全九形 + ātm 仅高置信两形，SEED 新增 11 形（119→130）', () => {
    // 不定过去时·直陈（root aorist，带 v 插音不规则：1sg/1du/3pl 有 v）
    expect(analyzeSanskritVerb('abhūt')?.tense).toBe('aor')
    expect(analyzeSanskritVerb('abhūt')?.voice).toBe('para')
    expect(analyzeSanskritVerb('abhūt')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('abhūvam')?.tense).toBe('aor')
    expect(analyzeSanskritVerb('abhūvam')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('abhūvan')?.tense).toBe('aor')
    expect(analyzeSanskritVerb('abhūvan')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('abhūvan')?.number).toBe('pl')
    // ātm 仅高置信两形（3sg/3du）
    expect(analyzeSanskritVerb('abhūta')?.tense).toBe('aor')
    expect(analyzeSanskritVerb('abhūtām')?.tense).toBe('aor')
    // 同形合法多解：abhūta 命中 para 2pl / ātm 3sg；abhūtām 命中 para 3du / ātm 3du（不同 voice/number，非虚增）
    const abhutaList = analyzeSanskritVerbs('abhūta')
    expect(abhutaList.some((a) => a.voice === 'atm' && a.purusha === '3' && a.number === 'sg' && a.tense === 'aor')).toBe(true)
    expect(abhutaList.some((a) => a.voice === 'para' && a.purusha === '2' && a.number === 'pl' && a.tense === 'aor')).toBe(true)
    // 单值查询返回先登记的 para（先到先得，向后兼容）
    expect(analyzeSanskritVerb('abhūta')?.voice).toBe('para')
    expect(analyzeSanskritVerbs('abhūtām').length).toBeGreaterThanOrEqual(2)
    // 不与他善现在时混淆：abhūt 只命中 aorist，不含 pres
    expect(analyzeSanskritVerbs('abhūt').every((a) => a.tense === 'aor')).toBe(true)
    // features 标注含「不定过去时」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'abhūt')
    expect(f?.features).toContain('不定过去时')
  })

  it('√kṛ 命令式（imp，第8类祈使式特征范式）：para 全九形，SEED 新增 9 形（130→139）', () => {
    // 第8类祈使式：guna kar- 插 -o- / karav- 第一人称 / kuru 2sg / kurv- 3pl
    expect(analyzeSanskritVerb('karotu')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('karotu')?.voice).toBe('para')
    expect(analyzeSanskritVerb('karotu')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('kuru')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('kuru')?.purusha).toBe('2')
    expect(analyzeSanskritVerb('kurvantu')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('kurvantu')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('kurvantu')?.number).toBe('pl')
    expect(analyzeSanskritVerb('karavāṇi')?.mood).toBe('imp')
    expect(analyzeSanskritVerb('karavāṇi')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('karota')?.purusha).toBe('2')
    expect(analyzeSanskritVerb('karota')?.number).toBe('pl')
    // 不与他善现在时混淆：karotu 只命中 imp，不含 ind
    expect(analyzeSanskritVerbs('karotu').every((a) => a.mood === 'imp')).toBe(true)
    // features 标注含「命令式」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'karotu')
    expect(f?.features).toContain('命令式')
  })

  it('√kṛ 虚拟式·祈愿式（opt，kurv-ī- 干）：仅单数三形（中置信），SEED 新增 3 形（139→142）', () => {
    expect(analyzeSanskritVerb('kurvīt')?.mood).toBe('opt')
    expect(analyzeSanskritVerb('kurvīt')?.voice).toBe('para')
    expect(analyzeSanskritVerb('kurvīt')?.purusha).toBe('3')
    expect(analyzeSanskritVerb('kurvīt')?.number).toBe('sg')
    expect(analyzeSanskritVerb('kurvīyam')?.mood).toBe('opt')
    expect(analyzeSanskritVerb('kurvīyam')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('kurvīḥ')?.purusha).toBe('2')
    // 不与他善现在时/命令式混淆：kurvīt 只命中 opt
    expect(analyzeSanskritVerbs('kurvīt').every((a) => a.mood === 'opt')).toBe(true)
    // features 标注含「祈愿式」
    const f = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p)).find((x) => x.form === 'kurvīt')
    expect(f?.features).toContain('祈愿式')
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

  it('analyzeSanskritVerbs 一形多解：āsa 三解（完成时 1sg / 3sg / 2pl 同形）', () => {
    // 梵语完成时词尾：1sg 与 3sg 同为 -a，2pl 亦为 -a；√as 完成时 ās+a 三处同形，
    // 这是教科书级同形例，单值索引只能保留先到的一条，故必须走多解。
    const list = analyzeSanskritVerbs('āsa')
    expect(list).toHaveLength(3)
    expect(list.map((a) => `${a.tense}/${a.purusha}/${a.number}`).sort()).toEqual([
      'perf/1/sg',
      'perf/2/pl',
      'perf/3/sg',
    ])
    expect(list.every((a) => a.root === 'as')).toBe(true)
    // 单值查询仍返回先登记的那条（向后兼容，行为与改造前一致）
    expect(analyzeSanskritVerb('āsa')?.purusha).toBe('1')
    expect(analyzeSanskritVerb('āsa')?.number).toBe('sg')
  })

  it('analyzeSanskritVerbs 一形多解：vidus 跨时态两解（现在时 3pl 与完成时 3pl）', () => {
    // √vid 第2类(athematic) 现在时 3pl 词尾 -us 与完成时 3pl 词尾 -us 同形。
    const list = analyzeSanskritVerbs('vidus')
    expect(list).toHaveLength(2)
    expect(list.map((a) => a.tense).sort()).toEqual(['perf', 'pres'])
    expect(list.every((a) => a.root === 'vid')).toBe(true)
    expect(list.every((a) => a.purusha === '3' && a.number === 'pl')).toBe(true)
  })

  it('analyzeSanskritVerbs 一形多解：veda 两解（完成时 1sg / 3sg）', () => {
    const list = analyzeSanskritVerbs('veda')
    expect(list).toHaveLength(2)
    expect(list.map((a) => a.purusha).sort()).toEqual(['1', '3'])
    expect(list.every((a) => a.root === 'vid' && a.tense === 'perf')).toBe(true)
  })

  it('analyzeSanskritVerbs 未命中与空输入返回空数组（不抛错）', () => {
    expect(analyzeSanskritVerbs('')).toEqual([])
    expect(analyzeSanskritVerbs('zzzzz')).toEqual([])
    // 唯一形仍只有一条，不因改造而虚增
    expect(analyzeSanskritVerbs('asti')).toHaveLength(1)
  })

  it('梵语原生维度标签齐全（双数 dual / 他善·自善·被动）', () => {
    expect(SANSKRIT_NUMBER_LABELS.du).toBe('双数')
    expect(SANSKRIT_VOICE_LABELS.para).toBe('他善（主动）')
    expect(SANSKRIT_VOICE_LABELS.atm).toBe('自善（中动）')
  })

  it('连声串联：连写形经连声索引还原（asmyasti = asmi + asti）', () => {
    // 连声会改动边界（i → y），故**正向枚举词对**生成索引，而非从结果串切分点反推底层两词
    const splits = splitSanskritSandhi('asmyasti')
    expect(splits.length).toBeGreaterThan(0)
    expect(splits[0].left).toBe('asmi')
    expect(splits[0].right).toBe('asti')
    const an = analyzeSanskritVerbsWithSandhi('asmyasti')
    expect(an).toHaveLength(1)
    expect(an[0].root).toBe('as')
    expect(an[0].tense).toBe('pres')
    expect(an[0].purusha).toBe('1')
    expect(an[0].number).toBe('sg')
  })

  it('连声串联：astyasti 还原为 asti + asti（左词取完成时/现在时各自那一形）', () => {
    const an = analyzeSanskritVerbsWithSandhi('astyasti')
    expect(an).toHaveLength(1)
    expect(an[0].root).toBe('as')
    expect(an[0].purusha).toBe('3')
    expect(an[0].number).toBe('sg')
  })

  it('连声串联：直接形不进连声索引，未命中与边界返回空数组（不臆造）', () => {
    // asti 是词库内的直接形，不是连声产物
    expect(analyzeSanskritVerbsWithSandhi('asti')).toEqual([])
    expect(splitSanskritSandhi('asti')).toEqual([])
    expect(analyzeSanskritVerbsWithSandhi('')).toEqual([])
    expect(analyzeSanskritVerbsWithSandhi('zzzzz')).toEqual([])
  })
})
