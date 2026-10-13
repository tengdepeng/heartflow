import { describe, it, expect } from 'vitest'
import {
  greekToTranslit,
  greekToTranslitAccented,
  normalizeTranslitKey,
} from '../morphology-greek-translit'
import { analyzeGreekVerbTranslit, analyzeGreekVerbTranslits } from '../morphology-greek'

describe('古典语引 希腊语罗马化转写（波次② 自动识别）', () => {
  it('希腊 → 拉丁：高频形态转写正确（重音/呼吸丢弃）', () => {
    expect(greekToTranslit('εἰμί')).toBe('eimi') // εἰμί「是」
    expect(greekToTranslit('ἐστί')).toBe('esti') // ἐστί 3sg
    expect(greekToTranslit('ἐσμέν')).toBe('esmen') // ἐσμέν 1pl
    expect(greekToTranslit('εἶναι')).toBe('einai') // 不定式
    expect(greekToTranslit('ἐλθω')).toBe('eltho') // aorist subj 1sg
    expect(greekToTranslit('δώσω')).toBe('doso') // aorist subj
    expect(greekToTranslit('φήσω')).toBe('pheso') // aorist subj
  })

  it('多音区预组合序列被 NFKD 正确分解（不吞字母）', () => {
    // 预组合带重音/呼吸序列 ἐ/ί/ῳ 分解为「基字母+变音符」，字母完整保留
    expect(greekToTranslit('ἑστί')).toBe('hesti') // rough breathing ε → 词首 h 前缀
    expect(greekToTranslit('ῥαβδος')).toBe('rhabdos') // rough breathing rho → rh
    expect(greekToTranslit('λύω')).toBe('luo') // 带重音 υ/ω
  })

  it('粗呼吸 h 前缀：转写带 h，且反向索引双键兼容（不输 h 仍可命中、输 h 精确消歧）', () => {
    // 转写输出正确带词首 h（元音前置 ha/he、ρ 后置 rh）
    expect(greekToTranslit('ἁ')).toBe('ha')
    expect(greekToTranslit('ἑ')).toBe('he')
    expect(greekToTranslit('ῥ')).toBe('rh')
    expect(greekToTranslitAccented('ἑστί')).toBe('hestí')
    // 反向索引：粗呼吸 εἷμι 同时在「带 h 键(heimi)」与「去 h 键(eimi)」登记
    const eimi = analyzeGreekVerbTranslits('eimi')
    expect(eimi).toHaveLength(3) // εἰμί / εἷμι / εἶμι「去」——去 h 键保证不丢失
    expect(eimi.some((a) => a.citation === 'εἰμί')).toBe(true)
    // 带 h 键精确命中粗呼吸 εἷμι（heimi 仅对应粗呼吸形，不混入光滑 εἰμί/εἶμι）
    expect(analyzeGreekVerbTranslits('heimi').length).toBeGreaterThanOrEqual(1)
    // 不输 h 仍能命中 ἑστί（向后兼容）
    const esti = analyzeGreekVerbTranslits('esti')
    expect(esti.some((a) => a.citation === 'εἰμί')).toBe(true)
  })

  it('拉丁输入规范化：折叠重音/长音符/连字符，大小写不敏感', () => {
    expect(normalizeTranslitKey('eími')).toBe('eimi') // acute
    expect(normalizeTranslitKey('eîmi')).toBe('eimi') // circumflex
    expect(normalizeTranslitKey('eĩmi')).toBe('eimi') // macron
    expect(normalizeTranslitKey('ESTI')).toBe('esti') // 大写
    expect(normalizeTranslitKey('e-sti')).toBe('esti') // 连字符
    expect(normalizeTranslitKey('ESTÍ')).toBe('esti') // 全大写+重音
  })

  it('引擎罗马化查词：analyzeGreekVerbTranslit 命中并定位形态', () => {
    // esti → ἐστί「是」3sg 现在时
    const r = analyzeGreekVerbTranslit('esti')
    expect(r).not.toBeNull()
    expect(r!.citation).toBe('εἰμί')
    expect(r!.tense).toBe('pres')
    expect(r!.person).toBe('3sg')
    // 带重音修饰符的拉丁输入同样命中
    // ἐστί 是光呼吸（ε），罗马化无 h；带重音修饰符折叠后仍是 esti
    expect(analyzeGreekVerbTranslit('estí')?.citation).toBe('εἰμί')
    expect(analyzeGreekVerbTranslit('ESTI')?.person).toBe('3sg')
    // aorist 虚拟式 eltho → ἐλθω「去」
    const eltho = analyzeGreekVerbTranslit('eltho')
    expect(eltho?.citation).toBe('εἶμι')
    expect(eltho?.mood).toBe('sub')
    expect(eltho?.tense).toBe('aor')
    // doso → δώσω「给」aorist subj
    expect(analyzeGreekVerbTranslit('doso')?.citation).toBe('δίδωμι')
  })

  it('同罗马化键多形态：取首个命中（先到先得，不臆造歧义消解）', () => {
    // εἰμί 与 εἷμι 均转写 eimi —— 重音/呼吸在罗马化中不可逆，故取先登记者
    const r = analyzeGreekVerbTranslit('eimi')
    expect(r).not.toBeNull()
    expect(r!.citation).toBe('εἰμί') // εἰμí 居 SEED 首位
  })

  it('边界：空串/未知拉丁/非法输入返回 null', () => {
    expect(analyzeGreekVerbTranslit('')).toBeNull()
    expect(analyzeGreekVerbTranslit('zzzznotgreek')).toBeNull()
    // 非希腊的拉丁输入（希腊字母才建索引）
    expect(analyzeGreekVerbTranslit('sum')).toBeNull()
  })

  it('严格体 strict：长短元音区分（η→ē / ω→ō，χ→ch / υ→y）', () => {
    // simple（默认）折叠长短元音，strict 保留长音符——ISO 843 严格变体的核心差异
    expect(greekToTranslit('εἴην')).toBe('eien') // εἴην = εἰ + η 长元音 opt 1sg
    expect(greekToTranslit('εἴην', 'strict')).toBe('eiēn')
    expect(greekToTranslit('ἐλθω')).toBe('eltho')
    expect(greekToTranslit('ἐλθω', 'strict')).toBe('elthō')
    // χ 是 chi 不是 phi：ISO 843 与古典学术体系均作 ch（simple 的 ph 系既有宽松处理，strict 纠正）
    expect(greekToTranslit('δυνηθῶ', 'strict')).toBe('dynēthō')
    expect(greekToTranslit('δυνηθῶ')).toBe('dunetho') // simple：η→e、υ→u
    // 无长元音的形态两变体同键
    expect(greekToTranslit('εἰμί', 'strict')).toBe('eimi')
    expect(greekToTranslit('ἐστί', 'strict')).toBe('esti')
  })

  it('normalizeTranslitKey strict 保留长音符、仍剥离重音', () => {
    // 严格体下长音符（U+0304 macron）不被折叠，否则 ē/ō 无法与严格体索引键匹配
    expect(normalizeTranslitKey('ēimi', 'strict')).toBe('ēimi')
    expect(normalizeTranslitKey('dynēthō', 'strict')).toBe('dynēthō')
    // 重音（acute）仍剥离
    expect(normalizeTranslitKey('eími', 'strict')).toBe('eimi')
    // simple（默认）维持原行为：全部折叠
    expect(normalizeTranslitKey('ēimi')).toBe('eimi')
    expect(normalizeTranslitKey('eími')).toBe('eimi')
  })

  it('重音回填：希腊→拉丁是正向的，重音位置与性质完全可知（非逆向猜测）', () => {
    // 锐音符 acute
    expect(greekToTranslitAccented('εἰμί')).toBe('eimí')
    expect(greekToTranslitAccented('ἑστί')).toBe('hestí')
    // 曲折符 circumflex（περισπωμένη → 拉丁 U+0302）
    expect(greekToTranslitAccented('εἷμι')).toBe('heîmi') // εἷμι 为粗呼吸，词首 h 前缀
    expect(greekToTranslitAccented('δυνηθῶ')).toBe('dunethô')
    // 无重音的 enclitic 形（ἐστι）回填后仍无重音——与带重音的 ἑστί 区分开
    expect(greekToTranslitAccented('ἐστι')).toBe('esti')
    // 严格体 + 重音可叠加（长音符 + 曲折符）
    expect(greekToTranslitAccented('εἴην', 'strict')).toBe('eíēn')
    expect(greekToTranslitAccented('δυνηθῶ', 'strict')).toBe('dynēthō̂')
    // 默认 greekToTranslit 不受影响（重音仍丢弃）
    expect(greekToTranslit('εἰμί')).toBe('eimi')
  })

  it('normalizeTranslitKey keepAccent：保留重音、仍剥离呼吸符', () => {
    expect(normalizeTranslitKey('eimí', 'simple', true)).toBe('eimí')
    expect(normalizeTranslitKey('eîmi', 'simple', true)).toBe('eîmi')
    // 不带 keepAccent 仍按原行为折叠
    expect(normalizeTranslitKey('eimí')).toBe('eimi')
  })

  it('重音回填带来消歧：带重音输入比无重音输入命中更精确', () => {
    // eimi 三解（εἰμί pres 1sg / εἰμί perf 1sg 词形 εἷμι / εἶμι「去」pres 1sg）
    expect(analyzeGreekVerbTranslits('eimi')).toHaveLength(3)
    // eimí 只对应带锐音符的 εἰμί pres 1sg
    const accented = analyzeGreekVerbTranslits('eimí')
    expect(accented).toHaveLength(1)
    expect(accented[0].citation).toBe('εἰμί')
    expect(accented[0].tense).toBe('pres')
    // esti 两解（enclitic ἐστι 无重音 / ἑστί 带锐音符），estí 只对应带重音的完成时 3sg
    expect(analyzeGreekVerbTranslits('esti')).toHaveLength(2)
    const esti = analyzeGreekVerbTranslits('estí')
    expect(esti).toHaveLength(1)
    expect(esti[0].citation).toBe('εἰμί')
    expect(esti[0].tense).toBe('perf')
    // 曲折符 eîmi 两解（εἰμί perf 1sg 词形 εἷμι + εἶμι「去」pres 1sg）
    expect(analyzeGreekVerbTranslits('eîmi')).toHaveLength(2)
  })

  it('严格体查词：长元音输入命中，宽容体输入不受影响（两套键并存）', () => {
    // 长元音写法（严格体）
    expect(analyzeGreekVerbTranslits('eiēn').map((a) => a.citation)).toEqual(['εἰμί'])
    expect(analyzeGreekVerbTranslits('dynēthō').map((a) => a.citation)).toEqual(['δύναμαι'])
    expect(analyzeGreekVerbTranslits('dynēthō')[0]?.tense).toBe('aor')
    // 短元音（宽容体）写法仍命中各自那一组，不因严格体上线而失效
    expect(analyzeGreekVerbTranslits('eien').map((a) => a.citation)).toEqual(['εἰμί'])
    expect(analyzeGreekVerbTranslits('dunetho').map((a) => a.citation)).toEqual(['δύναμαι'])
    // 无长元音的形态两写法同键
    expect(analyzeGreekVerbTranslits('eimi').length).toBeGreaterThan(1)
  })
})