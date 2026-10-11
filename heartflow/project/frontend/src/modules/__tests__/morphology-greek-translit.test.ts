import { describe, it, expect } from 'vitest'
import {
  greekToTranslit,
  normalizeTranslitKey,
} from '../morphology-greek-translit'
import { analyzeGreekVerbTranslit } from '../morphology-greek'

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
    expect(greekToTranslit('ἑστί')).toBe('esti') // rough breathing ε
    expect(greekToTranslit('ῥαβδος')).toBe('rabdos') // rough breathing rho
    expect(greekToTranslit('λύω')).toBe('luo') // 带重音 υ/ω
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
})