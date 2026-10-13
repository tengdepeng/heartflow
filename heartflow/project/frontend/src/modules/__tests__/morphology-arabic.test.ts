// ============================================================
// 古典语引 · 阿拉伯语引擎 单测（OCTA 对标候选 D 第一门）
// 核心不变量：
// - 纯数据引擎：零 vue 依赖、零网络、零云端。
// - NFC 归一：阿拉伯语组合字符预组合/分解写法同键。
// - 不编造：DEFER 的双数/弱化变体一律不出现。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  ARABIC_VERB_SEED,
  analyzeArabicVerb,
  analyzeArabicVerbs,
  generateArabicVerb,
  arabicAnalysisLabel,
  isArabicScriptChar,
  resetArabicIndex,
} from '../morphology-arabic'

describe('古典语引 · 阿拉伯语形态引擎（候选 D 第一门）', () => {
  it('SEED 含 2 个规则动词（كَتَبَ 写 / ذَهَبَ 去）', () => {
    expect(ARABIC_VERB_SEED).toHaveLength(2)
    expect(ARABIC_VERB_SEED.map((p) => p.lemma)).toEqual(['كَتَب', 'ذَهَب'])
  })

  it('generateArabicVerb 产出全部显式形态（24 形）', () => {
    const all = ARABIC_VERB_SEED.flatMap((p) => generateArabicVerb(p))
    // 2 动词 × 12 形
    expect(all).toHaveLength(24)
  })

  it('过去时 3sg：كَتَبَ / ذَهَبَ 各自还原', () => {
    const kb = analyzeArabicVerb('كَتَبَ')
    expect(kb?.lemma).toBe('كَتَب')
    expect(kb?.tense).toBe('past')
    expect(kb?.person).toBe('3')
    expect(kb?.number).toBe('sg')
    expect(analyzeArabicVerb('ذَهَبَ')?.lemma).toBe('ذَهَب')
  })

  it('过去时完整六型（كَتَب 系）', () => {
    const expectMap: [string, string, string][] = [
      ['كَتَبَ', '3', 'sg'],
      ['كَتَبُوا', '3', 'pl'],
      ['كَتَبْتَ', '2', 'sg'],
      ['كَتَبْتُمْ', '2', 'pl'],
      ['كَتَبْتُ', '1', 'sg'],
      ['كَتَبْنَا', '1', 'pl'],
    ]
    for (const [form, person, number] of expectMap) {
      const a = analyzeArabicVerb(form)
      expect(a?.person, `form=${form}`).toBe(person)
      expect(a?.number, `form=${form}`).toBe(number)
      expect(a?.tense, `form=${form}`).toBe('past')
    }
  })

  it('现在时（带元音标准形）', () => {
    expect(analyzeArabicVerb('يَكْتُبُ')?.tense).toBe('pres')
    expect(analyzeArabicVerb('يَكْتُبُ')?.person).toBe('3')
    expect(analyzeArabicVerb('يَذْهَبُ')?.tense).toBe('pres')
    expect(analyzeArabicVerb('أَكْتُبُ')?.person).toBe('1')
    expect(analyzeArabicVerb('نَكْتُبُ')?.person).toBe('1')
  })

  it('命令式 2sg：اُكْتُبْ / اِذْهَبْ', () => {
    expect(analyzeArabicVerb('اُكْتُبْ')?.mood).toBe('imp')
    expect(analyzeArabicVerb('اِذْهَبْ')?.mood).toBe('imp')
  })

  it('未命中与空输入返回空数组 / null（不臆造）', () => {
    expect(analyzeArabicVerbs('')).toEqual([])
    expect(analyzeArabicVerbs('zzzzz')).toEqual([])
    expect(analyzeArabicVerb('ZZZZZ')).toBeNull()
  })

  it('不编造：DEFER 的双数与弱化变体不出现', () => {
    // 双数（أ）在 SEED 中未落地 ⇒ 不应有任何 du/double 解析
    const all = ARABIC_VERB_SEED.flatMap((p) => generateArabicVerb(p))
    expect(all.every((a) => a.number !== ('du' as never))).toBe(true)
    // 弱化元音变体（كُتِبَ）不在库
    expect(analyzeArabicVerb('كُتِبَ')).toBeNull()
  })

  it('arabicAnalysisLabel 拼装人称/数/时/语气标签', () => {
    const a = analyzeArabicVerb('كَتَبَ')!
    expect(arabicAnalysisLabel(a)).toBe('直陈式·过去时·第三人称·单数')
  })

  it('isArabicScriptChar 识别阿拉伯语区块（含扩展）', () => {
    expect(isArabicScriptChar('ك')).toBe(true)
    expect(isArabicScriptChar('َ')).toBe(true) // 阿拉伯 fatah 组合符
    expect(isArabicScriptChar('a')).toBe(false)
    expect(isArabicScriptChar('κ')).toBe(false) // 希腊
    expect(isArabicScriptChar('क')).toBe(false) // 天城体
  })

  it('NFC 归一：组合/分解写法命中同一键', () => {
    // ك + َ(组合写法) 与 ك + U+064E(分解写法) 应等价
    const composed = 'كَتَبَ'
    const decomposed = 'ك' + 'َ' + 'ت' + 'َ' + 'ب' + 'َ'
    expect(composed.normalize('NFC')).toBe(decomposed.normalize('NFC'))
    const a = analyzeArabicVerb(decomposed)
    expect(a?.lemma).toBe('كَتَب')
  })

  it('一形多解结构就绪（当前 SEED 无同形碰撞，但索引支持多解）', () => {
    // 当前库内每形唯一；断言 analyzeArabicVerbs 对已收录形返回数组且长度>=1
    expect(analyzeArabicVerbs('كَتَبَ').length).toBeGreaterThanOrEqual(1)
  })

  it('resetArabicIndex 后仍能解析（索引重建）', () => {
    expect(analyzeArabicVerb('كَتَبَ')?.lemma).toBe('كَتَب')
    resetArabicIndex()
    expect(analyzeArabicVerb('كَتَبَ')?.lemma).toBe('كَتَب')
  })
})