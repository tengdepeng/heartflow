import { describe, it, expect } from 'vitest'
import {
  detectClassicalLanguage,
  resolveClassicalVerb,
  resolveClassicalVerbs,
  CLASSICAL_LANGUAGES,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../morphology-langs'
import { examples } from '../morphology/morph-display'

describe('古典语引 多语言判别（波次②脚手架）', () => {
  it('希腊字母 → greek（含扩展区块 εἰμί / ἐστί）', () => {
    expect(detectClassicalLanguage('εἰμί')).toBe('greek')
    expect(detectClassicalLanguage('ἐστί')).toBe('greek')
    expect(detectClassicalLanguage('λόγος')).toBe('greek')
  })

  it('天城体 → sanskrit（अस् / भवति）', () => {
    expect(detectClassicalLanguage('अस्')).toBe('sanskrit')
    expect(detectClassicalLanguage('भवति')).toBe('sanskrit')
  })

  it('拉丁字母 / 罗马化转写 → null（不自动判别拉丁，需调用方显式按语言查）', () => {
    expect(detectClassicalLanguage('sum')).toBeNull()
    expect(detectClassicalLanguage('eimi')).toBeNull() // 罗马化希腊，非原生字母
    expect(detectClassicalLanguage('bhavati')).toBeNull() // 罗马化梵语
  })

  it('空串 → null', () => {
    expect(detectClassicalLanguage('')).toBeNull()
  })

  it('语言枚举与中文标签齐全', () => {
    // 候选 D：新增阿拉伯语（扩标后的既有枚举断言同步更新）
    expect(CLASSICAL_LANGUAGES).toEqual(['latin', 'greek', 'sanskrit', 'arabic'])
    const langs: ClassicalLanguage[] = ['latin', 'greek', 'sanskrit', 'arabic']
    for (const l of langs) expect(CLASSICAL_LANGUAGE_LABELS[l]).toBeTruthy()
  })

  it('候选 D：阿拉伯脚本判别 + 路由还原（新增语言不误伤既有三语）', () => {
    // 阿拉伯字母 → arabic
    expect(detectClassicalLanguage('كَتَبَ')).toBe('arabic')
    // 路由可还原出候选 D 词库中的形态
    const list = resolveClassicalVerbs('كَتَبَ')
    expect(list.length).toBeGreaterThan(0)
    expect(list[0].language).toBe('arabic')
    expect(list[0].lemma).toBe('كَتَب')
    // 既有三语判别零回归
    expect(detectClassicalLanguage('ἐστί')).toBe('greek')
    expect(detectClassicalLanguage('क')).toBe('sanskrit')
    expect(detectClassicalLanguage('asti')).toBeNull() // 罗马化仍需 hint
  })

  it('快捷示例含阿拉伯语原生字形，且可被真实解析（引导不是死按钮）', () => {
    // 原生文字示例：希腊（ἐστί）/ 阿拉伯（كَتَبَ）可被 detect 判别；
    // 拉丁 / 梵语示例是罗马化转写，按设计 detect 返回 null（走 hint 路由），故不断言。
    expect(examples.some(e => detectClassicalLanguage(e) === 'greek')).toBe(true)
    const arabicExample = examples.find(e => detectClassicalLanguage(e) === 'arabic')
    expect(arabicExample).toBe('كَتَبَ')
    // 该示例必须能被统一入口真实还原，避免点了没结果
    expect(resolveClassicalVerbs(arabicExample!).length).toBeGreaterThan(0)
  })
})


describe('古典语引 跨引擎统一路由（波次② 判别联动）', () => {
  it('原生希腊字母自动路由到希腊引擎并还原', () => {
    const r = resolveClassicalVerb('εἰμί') as ClassicalVerbResolution
    expect(r.language).toBe('greek')
    expect(r.citation).toBe('εἰμί')
    expect(r.lemma).toBe('εἶναι')
    // 归一标签含 mood·voice·tense·person（原始枚举值）
    expect(r.label).toBe('ind·act·pres·1sg')
  })

  it('希腊 aorist 虚拟式等「时态×语气」交叉形态同样可路由还原', () => {
    const r = resolveClassicalVerb('ἐλθω') as ClassicalVerbResolution
    expect(r.language).toBe('greek')
    expect(r.citation).toBe('εἶμι')
    expect(r.label).toContain('sub') // 虚拟式
    expect(r.label).toContain('aor') // 不定过去时
  })

  it('梵语 IAST 罗马化：拉丁字母无法凭字符自动判别，须给 hint 上下文路由', () => {
    expect(detectClassicalLanguage('asti')).toBeNull() // 裸 IAST 字符是拉丁字母
    expect(resolveClassicalVerb('asti')).toBeNull() // 无 hint → 不臆造
    const r = resolveClassicalVerb('asti', 'sanskrit') as ClassicalVerbResolution
    expect(r.language).toBe('sanskrit')
    expect(r.citation).toBe('as')
    expect(r.lemma).toBe('as') // 梵语 lemma 真源是词根 root
    expect(r.label).toContain('ind')
    expect(r.label).toContain('pres') // 梵语现在时 tense 值（与希腊同构枚举）
  })

  it('天城体输入：先转 IAST 再查梵语引擎，故能命中真实词形', () => {
    // 文字判别命中 sanskrit，且天城体经 IAST 映射后命中引擎词库
    expect(detectClassicalLanguage('अस्ति')).toBe('sanskrit')
    const r = resolveClassicalVerb('अस्ति') as ClassicalVerbResolution
    expect(r.language).toBe('sanskrit')
    expect(r.citation).toBe('as')
    expect(r.label).toContain('pres')
    // 更多天城体真实词形（√bhū/√kṛ/√vid）
    expect((resolveClassicalVerb('भवति') as ClassicalVerbResolution).citation).toBe('bhū')
    expect((resolveClassicalVerb('करोति') as ClassicalVerbResolution).citation).toBe('kṛ')
    expect((resolveClassicalVerb('वेद्मि') as ClassicalVerbResolution).citation).toBe('vid')
    expect((resolveClassicalVerb('वेत्ति') as ClassicalVerbResolution).citation).toBe('vid')
  })

  it('天城体字形在词库外时仍返 null（不臆造还原）', () => {
    // 天城体但非引擎词库形态
    expect(resolveClassicalVerb('अहम्')).toBeNull()
  })

  it('拉丁语不代劳（latin 反向索引在 morphology-irregular，本模块不臆造分析结果）', () => {
    expect(resolveClassicalVerb('sum', 'latin')).toBeNull()
  })

  it('边界：空串 / 未知词形返回 null 不抛错', () => {
    expect(resolveClassicalVerb('')).toBeNull()
    expect(resolveClassicalVerb('ψψψ')).toBeNull() // 希腊字母但不在词库
  })
})
describe('古典语引 罗马化希腊语自动识别（路由层）', () => {
  it('罗马化拉丁输入经 hint=greek 或默认路由命中希腊引擎', () => {
    // 罗马化希腊（esti/eimi）字符是拉丁字母，detectClassicalLanguage 无法判别
    expect(detectClassicalLanguage('esti')).toBeNull()
    // 显式 hint greek → 命中罗马化索引
    const hinted = resolveClassicalVerb('esti', 'greek')
    expect(hinted?.language).toBe('greek')
    expect(hinted?.citation).toBe('εἰμί')
    // 带重音修饰符同样命中
    expect(resolveClassicalVerb('estí', 'greek')?.citation).toBe('εἰμί')
    // aorist 虚拟式 eltho → ἐλθω「去」
    expect(resolveClassicalVerb('eltho', 'greek')?.citation).toBe('εἶμι')
  })

  it('resolveClassicalVerbs 一形多解：梵语 āsa 三解（完成时 1sg/3sg/2pl 同形）', () => {
    const list = resolveClassicalVerbs('āsa', 'sanskrit')
    expect(list).toHaveLength(3)
    expect(list.every((r) => r.language === 'sanskrit')).toBe(true)
    expect(list.every((r) => r.lemma === 'as')).toBe(true)
    expect(list.map((r) => r.label).sort()).toEqual([
      'ind·para·perf·1·sg',
      'ind·para·perf·2·pl',
      'ind·para·perf·3·sg',
    ])
    // 单值接口仍取先登记的一条（向后兼容，行为与改造前一致）
    expect(resolveClassicalVerb('āsa', 'sanskrit')?.label).toBe('ind·para·perf·1·sg')
  })

  it('resolveClassicalVerbs 一形多解：梵语 vidus 跨时态两解（现在时 3pl 与完成时 3pl）', () => {
    const list = resolveClassicalVerbs('vidus', 'sanskrit')
    expect(list).toHaveLength(2)
    expect(list.map((r) => r.label).sort()).toEqual(['ind·para·perf·3·pl', 'ind·para·pres·3·pl'])
    expect(list.every((r) => r.lemma === 'vid')).toBe(true)
  })

  it('resolveClassicalVerbs 一形多解：希腊 ᾖ 含 present 与 aorist 两种解读', () => {
    const list = resolveClassicalVerbs('ᾖ')
    expect(list.length).toBeGreaterThan(1)
    expect(list.every((r) => r.language === 'greek')).toBe(true)
    const tenses = list.map((r) => (r.analysis as { tense: string }).tense)
    expect(tenses).toContain('pres')
    expect(tenses).toContain('aor')
  })

  it('resolveClassicalVerbs 罗马化多解：eimi 落三解（εἰμί 现在时/完成时 + εἶμι「去」）', () => {
    // 罗马化丢重音：εἰμί（现在时 1sg）、εἰμί 的完成时 1sg（词形 εἷμι）、mi-动词 εἶμι「去」三者同键。
    const list = resolveClassicalVerbs('eimi', 'greek')
    expect(list).toHaveLength(3)
    const cites = list.map((r) => r.citation)
    expect(cites).toContain('εἰμί')
    expect(cites).toContain('εἶμι')
    const eimiTenses = list
      .filter((r) => r.citation === 'εἰμί')
      .map((r) => (r.analysis as { tense: string }).tense)
    expect(eimiTenses.sort()).toEqual(['perf', 'pres'])
  })

  it('连声兜底：路由层连写形也能还原（asmyasti → asmi + asti）', () => {
    // 词库直接查不到连写形 → 走正向生成的连声索引还原，取左词候选
    const list = resolveClassicalVerbs('asmyasti', 'sanskrit')
    expect(list).toHaveLength(1)
    expect(list[0].language).toBe('sanskrit')
    expect(list[0].lemma).toBe('as')
    expect(list[0].citation).toBe('as')
    // 单值接口同样命中
    expect(resolveClassicalVerb('asmyasti', 'sanskrit')?.lemma).toBe('as')
    // 直接形不受影响（仍走词库直查，不退化成连声）
    expect(resolveClassicalVerb('asti', 'sanskrit')?.label).toBe('ind·para·pres·3·sg')
  })

  it('resolveClassicalVerbs 天城体多解：अस्ति 走天城体→IAST 后仍只有一解（不虚增）', () => {
    const list = resolveClassicalVerbs('अस्ति')
    expect(list).toHaveLength(1)
    expect(list[0].language).toBe('sanskrit')
    expect(list[0].citation).toBe('as')
  })

  it('resolveClassicalVerbs 未命中与边界返回空数组（不抛错、不臆造）', () => {
    expect(resolveClassicalVerbs('')).toEqual([])
    expect(resolveClassicalVerbs('ψψψ')).toEqual([]) // 希腊字母但不在词库
    expect(resolveClassicalVerbs('sum', 'latin')).toEqual([]) // latin 不代劳
    expect(resolveClassicalVerbs('asti')).toEqual([]) // 无 hint 的罗马化 → 不臆造
    expect(resolveClassicalVerbs('asti', 'sanskrit')).toHaveLength(1) // 唯一形不虚增
  })
})
