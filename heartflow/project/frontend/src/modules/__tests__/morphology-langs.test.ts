import { describe, it, expect } from 'vitest'
import {
  detectClassicalLanguage,
  resolveClassicalVerb,
  CLASSICAL_LANGUAGES,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../morphology-langs'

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
    expect(CLASSICAL_LANGUAGES).toEqual(['latin', 'greek', 'sanskrit'])
    const langs: ClassicalLanguage[] = ['latin', 'greek', 'sanskrit']
    for (const l of langs) expect(CLASSICAL_LANGUAGE_LABELS[l]).toBeTruthy()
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
})
